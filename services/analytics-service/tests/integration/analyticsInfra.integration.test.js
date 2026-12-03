/**
 * Real MongoDB + Redis + RabbitMQ checks. Skipped unless RUN_INTEGRATION=1.
 */

const mongoose = require('mongoose')
const { Redis } = require('ioredis')
const amqp = require('amqplib')
const { waitUntil } = require('../helpers/waitUntil')

const runIntegration = process.env.RUN_INTEGRATION === '1'

const mongoUrl = process.env.ANALYTICS_TEST_MONGO_URL || 'mongodb://127.0.0.1:27017/eventflow_analytics_test'
const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6380'
const rabbitUrl = process.env.RABBITMQ_URL || 'amqp://eventflow_test:eventflow_test@127.0.0.1:5673'

describe('analytics-service infrastructure integration', () => {
    if (!runIntegration) {
        test.skip('AN-INT-001 skipped: set RUN_INTEGRATION=1 with compose.test.yml services running', () => {})
        return
    }

    let redis
    let connection
    let channel

    beforeAll(async () => {
        await mongoose.connect(mongoUrl)
        redis = new Redis(redisUrl)
        await redis.flushdb()
        connection = await amqp.connect(rabbitUrl)
        channel = await connection.createChannel()
        await channel.assertQueue('events', { durable: true })
        await channel.purgeQueue('events')
    })

    afterAll(async () => {
        if (channel) await channel.close()
        if (connection) await connection.close()
        if (redis) await redis.quit()
        await mongoose.disconnect()
    })

    afterEach(async () => {
        const collections = await mongoose.connection.db.collections()
        for (const collection of collections) {
            await collection.deleteMany({})
        }
        await redis.flushdb()
        await channel.purgeQueue('events')
    })

    test('AN-INT-001 top-events counts match a hand-computed fixture and isolate projects', async () => {
        const Event = require('../../models/Event')
        const projectA = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011')
        const projectB = new mongoose.Types.ObjectId('507f1f77bcf86cd799439012')

        await Event.insertMany([
            { projectId: projectA, userId: 'u1', eventName: 'page_view', timestamp: new Date('2026-01-15T10:00:00.000Z') },
            { projectId: projectA, userId: 'u1', eventName: 'page_view', timestamp: new Date('2026-01-15T11:00:00.000Z') },
            { projectId: projectA, userId: 'u2', eventName: 'page_view', timestamp: new Date('2026-01-15T12:00:00.000Z') },
            { projectId: projectA, userId: 'u2', eventName: 'signup', timestamp: new Date('2026-01-16T09:00:00.000Z') },
            { projectId: projectB, userId: 'u9', eventName: 'page_view', timestamp: new Date('2026-01-15T10:00:00.000Z') }
        ])

        const topEvents = await Event.aggregate([
            { $match: { projectId: projectA } },
            { $group: { _id: '$eventName', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $project: { eventName: '$_id', count: 1, _id: 0 } }
        ])

        expect(topEvents).toEqual([
            { eventName: 'page_view', count: 3 },
            { eventName: 'signup', count: 1 }
        ])
    })

    test('AN-INT-002 DAU counts distinct users per day from the fixture', async () => {
        const Event = require('../../models/Event')
        const projectA = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011')

        await Event.insertMany([
            { projectId: projectA, userId: 'u1', eventName: 'page_view', timestamp: new Date('2026-01-15T10:00:00.000Z') },
            { projectId: projectA, userId: 'u1', eventName: 'click', timestamp: new Date('2026-01-15T11:00:00.000Z') },
            { projectId: projectA, userId: 'u2', eventName: 'page_view', timestamp: new Date('2026-01-15T12:00:00.000Z') },
            { projectId: projectA, userId: 'u2', eventName: 'signup', timestamp: new Date('2026-01-16T09:00:00.000Z') }
        ])

        const dau = await Event.aggregate([
            { $match: { projectId: projectA } },
            {
                $group: {
                    _id: {
                        day: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
                        userId: '$userId'
                    }
                }
            },
            { $group: { _id: '$_id.day', count: { $sum: 1 } } },
            { $sort: { _id: 1 } }
        ])

        expect(dau).toEqual([
            { _id: '2026-01-15', count: 2 },
            { _id: '2026-01-16', count: 1 }
        ])
    })

    test('AN-INT-003 Redis cache miss then hit uses EX 3600', async () => {
        const key = '507f1f77bcf86cd799439011'
        const payload = [{ eventName: 'page_view', count: 3 }]

        expect(await redis.get(key)).toBeNull()
        await redis.set(key, JSON.stringify(payload), 'EX', 3600)
        expect(JSON.parse(await redis.get(key))).toEqual(payload)
        const ttl = await redis.ttl(key)
        expect(ttl).toBeGreaterThan(0)
        expect(ttl).toBeLessThanOrEqual(3600)
    })

    test('AN-INT-004 consumer-style persistence from a queue message is observable in MongoDB', async () => {
        const Event = require('../../models/Event')
        const payload = {
            projectId: '507f1f77bcf86cd799439011',
            userId: 'user-int',
            eventName: 'checkout',
            timestamp: '2026-01-15T12:00:00.000Z'
        }

        channel.sendToQueue('events', Buffer.from(JSON.stringify(payload)))

        const msg = await waitUntilGet()
        const parsed = JSON.parse(msg.content.toString())
        await Event.create(parsed)
        channel.ack(msg)

        const stored = await Event.findOne({ userId: 'user-int', eventName: 'checkout' })
        expect(stored).not.toBeNull()
        expect(String(stored.projectId)).toBe(payload.projectId)

        async function waitUntilGet() {
            let received
            await waitUntil(async () => {
                received = await channel.get('events', { noAck: false })
                return Boolean(received)
            }, { message: 'expected queue message for analytics persistence' })
            return received
        }
    })
})
