const express = require('express');
require('dotenv').config({ quiet: true })
const app = express();
const PORT = process.env.PORT || 3002;
const mongoose = require('mongoose');
const amqp = require('amqplib');
app.use(express.json());
mongoose.connect('mongodb://mongo:27017/Task')
    .then(() => console.log("Mongodb connected"))
    .catch(() => console.log("Mongodb connection failed"));
const TaskSchema = new mongoose.Schema({
    title: String,
    description: String,
    userId: String
}, { timestamps: true })
const Task = mongoose.model('Task', TaskSchema);

let channel, connection;

async function connectRabbitMQWithRetry(retries = 5, delay = 3000) {
    while (retries) {
        try {
            connection = await amqp.connect('amqp://rabbitmq_node')
            channel = await connection.createChannel();
            await channel.assertQueue("task_created");
            console.log("Connected to RabbitMQ");
            return;
        } catch (error) {
            console.error("RabbitMQ connection error:", error.message);
            retries--;
            console.log("Retrying again", retries);
            await new Promise(res => setTimeout(res, delay))

        }
    }

}
app.post('/tasks', async (req, res) => {
    const { title, description, userId } = req.body;
    try {
        const task = new Task({ title, description, userId })
        await task.save();
        const message = {taskId: task._id, userId, title};
        if(!channel){
            return res.status(503).json({error: "RabbitMQ not connected"});
        }
        channel.sendToQueue("task_created", Buffer.from(JSON.stringify(message)));
       
        res.status(200).json({ message: "Task created successfully", task });
    } catch (error) {
        res.status(500).json({ error: error.message });

    }
})
app.get('/tasks', async (req, res) => {
    try {
        const tasks = await Task.find();
        res.status(200).json(tasks)
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
})
app.listen(PORT, () => {
    console.log(`Task Service listening on ${PORT}`);
    connectRabbitMQWithRetry();
})