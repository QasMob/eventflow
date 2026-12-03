const request = require('supertest')
const Project = require('../models/Project')
const Event = require('../models/Event')
const app = require('../app')

jest.mock('../models/Project')
jest.mock('../models/Event')
jest.mock('../utils/rabbitmq', () => ({
    publishEvent: jest.fn(),
    connect: jest.fn()
}))

const rabbitmq = require('../utils/rabbitmq')

const validProject = {
    _id: '507f1f77bcf86cd799439011',
    name: 'Analytics Project',
    apiKey: 'pk_valid_key'
}

function mockValidProject() {
    Project.findOne.mockResolvedValue(validProject)
}

describe('Event ingestion API', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        mockValidProject()
    })

    test('EV-INGEST-001 valid request creates an event, publishes it, and returns HTTP 201', async () => {
        const createdEvent = {
            _id: 'evt-1',
            projectId: validProject._id,
            userId: 'user-1',
            eventName: 'page_view',
            properties: { path: '/' },
            timestamp: '2026-01-15T12:00:00.000Z'
        }
        Event.create.mockResolvedValue(createdEvent)
        rabbitmq.publishEvent.mockReturnValue(true)

        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .send({
                userId: 'user-1',
                eventName: 'page_view',
                properties: { path: '/' }
            })

        expect(Event.create).toHaveBeenCalledWith({
            projectId: validProject._id,
            userId: 'user-1',
            eventName: 'page_view',
            properties: { path: '/' }
        })
        expect(rabbitmq.publishEvent).toHaveBeenCalledWith(createdEvent)
        expect(response.status).toBe(201)
        expect(response.body).toEqual({
            status: 'success',
            data: {
                event: {
                    eventCreated: createdEvent
                }
            }
        })
    })

    test('EV-INGEST-002 optional properties may be omitted', async () => {
        const createdEvent = {
            projectId: validProject._id,
            userId: 'user-2',
            eventName: 'signup'
        }
        Event.create.mockResolvedValue(createdEvent)

        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .send({ userId: 'user-2', eventName: 'signup' })

        expect(Event.create).toHaveBeenCalledWith({
            projectId: validProject._id,
            userId: 'user-2',
            eventName: 'signup',
            properties: undefined
        })
        expect(response.status).toBe(201)
    })

    test('EV-INGEST-003 missing userId returns HTTP 400 and does not persist or publish', async () => {
        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .send({ eventName: 'page_view' })

        expect(response.status).toBe(400)
        expect(Array.isArray(response.body)).toBe(true)
        expect(response.body[0]).toMatchObject({ path: 'userId' })
        expect(Event.create).not.toHaveBeenCalled()
        expect(rabbitmq.publishEvent).not.toHaveBeenCalled()
        expect(Project.findOne).not.toHaveBeenCalled()
    })

    test('EV-INGEST-004 missing eventName returns HTTP 400 and does not persist or publish', async () => {
        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .send({ userId: 'user-1' })

        expect(response.status).toBe(400)
        expect(response.body[0]).toMatchObject({ path: 'eventName' })
        expect(Event.create).not.toHaveBeenCalled()
        expect(rabbitmq.publishEvent).not.toHaveBeenCalled()
    })

    test('EV-INGEST-005 empty userId and eventName strings return HTTP 400', async () => {
        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .send({ userId: '', eventName: '' })

        expect(response.status).toBe(400)
        expect(Event.create).not.toHaveBeenCalled()
    })

    test('EV-INGEST-006 missing JSON body returns HTTP 400', async () => {
        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .set('Content-Type', 'application/json')
            .send({})

        expect(response.status).toBe(400)
        expect(Event.create).not.toHaveBeenCalled()
    })

    test('EV-INGEST-007 malformed JSON returns a client error and does not persist', async () => {
        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .set('Content-Type', 'application/json')
            .send('{"userId":')

        expect(response.status).toBeGreaterThanOrEqual(400)
        expect(Event.create).not.toHaveBeenCalled()
        expect(rabbitmq.publishEvent).not.toHaveBeenCalled()
    })

    test('EV-INGEST-008 Event.create rejection returns HTTP 400 and does not publish', async () => {
        Event.create.mockRejectedValue(new Error('duplicate key'))

        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .send({ userId: 'user-1', eventName: 'page_view' })

        expect(response.status).toBe(400)
        expect(response.body).toEqual({
            status: 'fail',
            message: 'bad request'
        })
        expect(rabbitmq.publishEvent).not.toHaveBeenCalled()
    })

    test('EV-INGEST-009 publish failure after persistence returns HTTP 400 (documented defect)', async () => {
        const createdEvent = {
            _id: 'evt-persisted',
            projectId: validProject._id,
            userId: 'user-1',
            eventName: 'page_view'
        }
        Event.create.mockResolvedValue(createdEvent)
        rabbitmq.publishEvent.mockImplementation(() => {
            throw new Error('channel closed')
        })

        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', validProject.apiKey)
            .send({ userId: 'user-1', eventName: 'page_view' })

        expect(Event.create).toHaveBeenCalled()
        expect(rabbitmq.publishEvent).toHaveBeenCalledWith(createdEvent)
        expect(response.status).toBe(400)
        expect(response.body.message).toBe('bad request')
    })
})
