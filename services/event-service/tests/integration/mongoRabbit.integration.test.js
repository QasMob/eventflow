/**
 * Real MongoDB + RabbitMQ checks. Skipped unless RUN_INTEGRATION=1
 * and the test Compose services are reachable.
 */

const mongoose = require('mongoose')
const amqp = require('amqplib')
const { waitUntil } = require('../helpers/waitUntil')

const runIntegration = process.env.RUN_INTEGRATION === '1'

const mongoUrl = process.env.EVENT_TEST_MONGO_URL || 'mongodb://127.0.0.1:27017/eventflow_event_test'
const rabbitUrl = process.env.RABBITMQ_URL || 'amqp://eventflow_test:eventflow_test@127.0.0.1:5673'

describe('event-service infrastructure integration', () => {
    if (!runIntegration) {
        test.skip('EV-INT-001 skipped: set RUN_INTEGRATION=1 with compose.test.yml services running', () => {})
        return
    }

    let connection
    let channel

    beforeAll(async () => {
        await mongoose.connect(mongoUrl)
        connection = await amqp.connect(rabbitUrl)
        channel = await connection.createChannel()
        await channel.assertQueue('events', { durable: true })
        await channel.purgeQueue('events')
    })

    afterAll(async () => {
        if (channel) {
            await channel.close()
        }
        if (connection) {
            await connection.close()
        }
        await mongoose.disconnect()
    })

    afterEach(async () => {
        const collections = await mongoose.connection.db.collections()
        for (const collection of collections) {
            await collection.deleteMany({})
        }
        await channel.purgeQueue('events')
    })

    test('EV-INT-001 persists a project and event in the isolated MongoDB database', async () => {
        const Project = require('../../models/Project')
        const Event = require('../../models/Event')

        const project = await Project.create({
            name: 'Integration Project',
            userId: new mongoose.Types.ObjectId(),
            apiKey: 'pk_integration_fixture'
        })

        const event = await Event.create({
            projectId: project._id,
            userId: 'end-user-1',
            eventName: 'page_view',
            properties: { path: '/pricing' },
            timestamp: new Date('2026-01-15T12:00:00.000Z')
        })

        const stored = await Event.findById(event._id)
        expect(stored.eventName).toBe('page_view')
        expect(String(stored.projectId)).toBe(String(project._id))
        expect(mongoose.connection.name).toBe('eventflow_event_test')
    })

    test('EV-INT-002 published messages can be consumed from the events queue', async () => {
        const payload = {
            userId: 'end-user-1',
            eventName: 'signup',
            projectId: '507f1f77bcf86cd799439011'
        }

        channel.sendToQueue('events', Buffer.from(JSON.stringify(payload)), { persistent: true })

        let received
        await waitUntil(async () => {
            received = await channel.get('events', { noAck: false })
            return Boolean(received)
        }, { message: 'expected a message on the events queue' })

        const parsed = JSON.parse(received.content.toString())
        expect(parsed).toEqual(payload)
        channel.ack(received)
    })
})
