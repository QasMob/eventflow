jest.mock('amqplib')

const amqp = require('amqplib')
const rabbitmq = require('../utils/rabbitmq')

describe('event-service RabbitMQ publisher', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    test('EV-MQ-001 connect asserts the durable events queue using default retry arguments', async () => {
        const assertQueue = jest.fn().mockResolvedValue({})
        const createChannel = jest.fn().mockResolvedValue({
            assertQueue,
            sendToQueue: jest.fn()
        })
        amqp.connect.mockResolvedValue({ createChannel })

        await rabbitmq.connect()

        expect(amqp.connect).toHaveBeenCalledWith(process.env.RABBITMQ_URL)
        expect(assertQueue).toHaveBeenCalledWith('events', { durable: true })
    })

    test('EV-MQ-002 publishEvent serializes the payload and sends it to events', async () => {
        const sendToQueue = jest.fn()
        rabbitmq.setChannelForTests({ sendToQueue })

        const event = { userId: 'u1', eventName: 'click', projectId: 'p1' }
        rabbitmq.publishEvent(event)

        expect(sendToQueue).toHaveBeenCalledWith(
            'events',
            Buffer.from(JSON.stringify(event))
        )
    })

    test('EV-MQ-003 connect retries then succeeds', async () => {
        const assertQueue = jest.fn().mockResolvedValue({})
        const createChannel = jest.fn().mockResolvedValue({ assertQueue })
        amqp.connect
            .mockRejectedValueOnce(new Error('ECONNREFUSED'))
            .mockResolvedValueOnce({ createChannel })

        await rabbitmq.connect(2, 1)

        expect(amqp.connect).toHaveBeenCalledTimes(2)
    })

    test('EV-MQ-004 connect throws after exhausting retries', async () => {
        amqp.connect.mockRejectedValue(new Error('down'))

        await expect(rabbitmq.connect(2, 1)).rejects.toThrow(
            'Could not connect to RabbitMQ after retries'
        )
    })
})
