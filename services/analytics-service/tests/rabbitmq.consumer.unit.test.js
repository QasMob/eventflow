jest.mock('amqplib')
jest.mock('../models/Event')

const amqp = require('amqplib')
const Event = require('../models/Event')
const rabbitmq = require('../utils/rabbitmq')

describe('analytics-service RabbitMQ consumer', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    test('AN-MQ-001 connect asserts the durable events queue', async () => {
        const assertQueue = jest.fn().mockResolvedValue({})
        const consume = jest.fn()
        const ack = jest.fn()
        amqp.connect.mockResolvedValue({
            createChannel: jest.fn().mockResolvedValue({ assertQueue, consume, ack })
        })

        await rabbitmq.connect()

        expect(assertQueue).toHaveBeenCalledWith('events', { durable: true })
    })

    test('AN-MQ-006 connect retries once then succeeds', async () => {
        const assertQueue = jest.fn().mockResolvedValue({})
        amqp.connect
            .mockRejectedValueOnce(new Error('ECONNREFUSED'))
            .mockResolvedValueOnce({
                createChannel: jest.fn().mockResolvedValue({ assertQueue })
            })

        await rabbitmq.connect(2, 1)

        expect(amqp.connect).toHaveBeenCalledTimes(2)
    })

    test('AN-MQ-007 connect throws after retries are exhausted', async () => {
        amqp.connect.mockRejectedValue(new Error('down'))

        await expect(rabbitmq.connect(2, 1)).rejects.toThrow(
            'Could not connect to RabbitMQ after retries'
        )
    })

    test('AN-MQ-002 successful consumption persists the event and acks the message', async () => {
        const ack = jest.fn()
        const channel = { ack }
        rabbitmq.setChannelForTests(channel)
        Event.create.mockResolvedValue({ _id: 'stored' })

        const payload = {
            projectId: '507f1f77bcf86cd799439011',
            userId: 'user-1',
            eventName: 'page_view'
        }
        const msg = { content: Buffer.from(JSON.stringify(payload)) }

        await rabbitmq.handleEventMessage(msg)

        expect(Event.create).toHaveBeenCalledWith(payload)
        expect(ack).toHaveBeenCalledWith(msg)
    })

    test('AN-MQ-003 persistence failure does not ack the message', async () => {
        const ack = jest.fn()
        rabbitmq.setChannelForTests({ ack })
        Event.create.mockRejectedValue(new Error('write failed'))

        const msg = {
            content: Buffer.from(JSON.stringify({ userId: 'u1', eventName: 'click' }))
        }

        await expect(rabbitmq.handleEventMessage(msg)).rejects.toThrow('write failed')
        expect(ack).not.toHaveBeenCalled()
    })

    test('AN-MQ-004 malformed JSON does not persist or ack', async () => {
        const ack = jest.fn()
        rabbitmq.setChannelForTests({ ack })

        const msg = { content: Buffer.from('not-json') }

        await expect(rabbitmq.handleEventMessage(msg)).rejects.toThrow()
        expect(Event.create).not.toHaveBeenCalled()
        expect(ack).not.toHaveBeenCalled()
    })

    test('AN-MQ-005 consumeEvent registers handleEventMessage on the events queue', async () => {
        const consume = jest.fn()
        rabbitmq.setChannelForTests({ consume })

        rabbitmq.consumeEvent()

        expect(consume).toHaveBeenCalledWith('events', rabbitmq.handleEventMessage)
    })
})
