const request = require('supertest')
const Project = require('../models/Project')
const Event = require('../models/Event')
const app = require('../app')
const { mockEventFindChain } = require('./helpers/eventFindChain')

jest.mock('../models/Project')
jest.mock('../models/Event')
jest.mock('../utils/rabbitmq', () => ({
    publishEvent: jest.fn(),
    connect: jest.fn()
}))

const rabbitmq = require('../utils/rabbitmq')

describe('API Key Authentication', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    test('EV-AUTH-002 rejects a nonexistent API key with HTTP 401 and does not query events', async () => {
        Project.findOne.mockResolvedValue(null)

        const response = await request(app)
            .get('/api/v1/events')
            .set('x-api-key', 'invalid_api_key')

        expect(Project.findOne).toHaveBeenCalledWith({
            apiKey: 'invalid_api_key'
        })
        expect(Event.find).not.toHaveBeenCalled()
        expect(response.status).toBe(401)
        expect(response.body).toEqual({
            status: 'fail',
            message: 'Unable to send api request'
        })
    })

    test('EV-AUTH-001 accepts a valid API key and continues request processing', async () => {
        const mockProject = {
            _id: 'mock_project_id',
            name: 'Mock Project',
            apiKey: 'valid_api_key'
        }

        Project.findOne.mockResolvedValue(mockProject)
        Event.find.mockReturnValue(mockEventFindChain([]))

        const response = await request(app)
            .get('/api/v1/events')
            .set('x-api-key', 'valid_api_key')

        expect(Project.findOne).toHaveBeenCalledWith({ apiKey: 'valid_api_key' })
        expect(Event.find).toHaveBeenCalledWith({ projectId: mockProject._id })
        expect(response.status).toBe(200)
        expect(response.body.status).toBe('success')
    })

    test('EV-AUTH-003 rejects a missing x-api-key header with HTTP 401', async () => {
        Project.findOne.mockResolvedValue(null)

        const response = await request(app).get('/api/v1/events')

        expect(Project.findOne).toHaveBeenCalledWith({ apiKey: undefined })
        expect(Event.find).not.toHaveBeenCalled()
        expect(response.status).toBe(401)
        expect(response.body.message).toBe('Unable to send api request')
    })

    test('EV-AUTH-004 rejects an empty x-api-key header with HTTP 401', async () => {
        Project.findOne.mockResolvedValue(null)

        const response = await request(app)
            .get('/api/v1/events')
            .set('x-api-key', '')

        expect(Project.findOne).toHaveBeenCalledWith({ apiKey: '' })
        expect(Event.find).not.toHaveBeenCalled()
        expect(response.status).toBe(401)
        expect(response.body).toEqual({
            status: 'fail',
            message: 'Unable to send api request'
        })
    })

    test('EV-AUTH-005 returns HTTP 401 when Project.findOne rejects', async () => {
        Project.findOne.mockRejectedValue(new Error('mongo unavailable'))

        const response = await request(app)
            .get('/api/v1/events')
            .set('x-api-key', 'any-key')

        expect(Event.find).not.toHaveBeenCalled()
        expect(response.status).toBe(401)
        expect(response.body).toEqual({
            status: 'fail',
            message: 'Unable to send api request'
        })
    })

    test('EV-AUTH-006 unauthorized ingest does not persist or publish', async () => {
        Project.findOne.mockResolvedValue(null)

        const response = await request(app)
            .post('/api/v1/events')
            .set('x-api-key', 'invalid_api_key')
            .send({ userId: 'user-1', eventName: 'page_view' })

        expect(response.status).toBe(401)
        expect(Event.create).not.toHaveBeenCalled()
        expect(rabbitmq.publishEvent).not.toHaveBeenCalled()
    })
})
