const amqp = require('amqplib')
const Event = require('../models/Event')

let channel

async function connect(retries = 5, delay = 5000) {
    for (let i = 0; i < retries; i++) {
        try {
            const connection = await amqp.connect(process.env.RABBITMQ_URL)
            channel = await connection.createChannel()
            await channel.assertQueue('events', { durable: true })
            console.log('Connected to RabbitMQ')
            return
        } catch (err) {
            console.log(`RabbitMQ not ready, retrying in ${delay / 1000}s... (${i + 1}/${retries})`)
            await new Promise(res => setTimeout(res, delay))
        }
    }
    throw new Error('Could not connect to RabbitMQ after retries')
}

async function handleEventMessage(msg) {
    const event = JSON.parse(msg.content.toString())
    await Event.create(event)
    channel.ack(msg)
}

function consumeEvent() {
    return channel.consume('events', handleEventMessage)
}

function setChannelForTests(testChannel) {
    channel = testChannel
}

exports.connect = connect
exports.consumeEvent = consumeEvent
exports.handleEventMessage = handleEventMessage
exports.setChannelForTests = setChannelForTests
