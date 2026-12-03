const request = require('supertest')
const mongoose = require('mongoose')
const Event = require('../models/Event')
const client = require('../utils/redis')

jest.mock('../utils/redis', () => ({
    get: jest.fn(),
    set: jest.fn(),
    quit: jest.fn()
}))

jest.mock('../models/Event')

const app = require('../app')

const projectId = '507f1f77bcf86cd799439011'
const aggregated = [
    { eventName: 'page_view', count: 3 },
    { eventName: 'signup', count: 1 }
]

describe('Top-events analytics', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        client.get.mockResolvedValue(null)
        client.set.mockResolvedValue('OK')
        Event.aggregate.mockResolvedValue(aggregated)
    })

    test('AN-TOP-001 cache miss aggregates events, caches with EX 3600, and returns counts', async () => {
        const response = await request(app)
            .get('/api/v1/analytics/top-events')
            .query({ projectId })

        expect(client.get).toHaveBeenCalledWith(projectId)
        expect(Event.aggregate).toHaveBeenCalledTimes(1)
        const pipeline = Event.aggregate.mock.calls[0][0]
        expect(pipeline[0].$match.projectId).toEqual(new mongoose.Types.ObjectId(projectId))
        expect(client.set).toHaveBeenCalledWith(
            projectId,
            JSON.stringify(aggregated),
            'EX',
            3600
        )
        expect(response.status).toBe(200)
        expect(response.body).toEqual({
            status: 'success',
            results: 2,
            data: { topEvents: aggregated }
        })
    })

    test('AN-TOP-002 cache hit returns cached payload and does not aggregate', async () => {
        client.get.mockResolvedValue(JSON.stringify(aggregated))

        const response = await request(app)
            .get('/api/v1/analytics/top-events')
            .query({ projectId })

        expect(Event.aggregate).not.toHaveBeenCalled()
        expect(client.set).not.toHaveBeenCalled()
        expect(response.status).toBe(200)
        expect(response.body.data.topEvents).toEqual(aggregated)
    })

    test('AN-TOP-003 invalid projectId on cache miss returns HTTP 400', async () => {
        const response = await request(app)
            .get('/api/v1/analytics/top-events')
            .query({ projectId: 'not-an-objectid' })

        expect(response.status).toBe(400)
        expect(response.body.status).toBe('fail')
        expect(Event.aggregate).not.toHaveBeenCalled()
    })

    test('AN-TOP-004 empty aggregation returns results 0', async () => {
        Event.aggregate.mockResolvedValue([])

        const response = await request(app)
            .get('/api/v1/analytics/top-events')
            .query({ projectId })

        expect(response.status).toBe(200)
        expect(response.body.results).toBe(0)
        expect(response.body.data.topEvents).toEqual([])
    })
})
