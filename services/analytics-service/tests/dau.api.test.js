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
const dauRows = [
    { _id: '2026-01-15', count: 2 },
    { _id: '2026-01-16', count: 1 }
]

describe('Daily active users analytics', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        client.get.mockResolvedValue(null)
        client.set.mockResolvedValue('OK')
        Event.aggregate.mockResolvedValue(dauRows)
    })

    test('AN-DAU-001 cache miss aggregates distinct users per day and caches EX 3600', async () => {
        const response = await request(app)
            .get('/api/v1/analytics/dau')
            .query({ projectId })

        expect(client.get).toHaveBeenCalledWith(`dau:${projectId}`)
        expect(Event.aggregate).toHaveBeenCalledTimes(1)
        const pipeline = Event.aggregate.mock.calls[0][0]
        expect(pipeline[0].$match.projectId).toEqual(new mongoose.Types.ObjectId(projectId))
        expect(pipeline[1].$group._id.userId).toBe('$userId')
        expect(client.set).toHaveBeenCalledWith(
            `dau:${projectId}`,
            JSON.stringify(dauRows),
            'EX',
            3600
        )
        expect(response.status).toBe(200)
        expect(response.body).toEqual({
            status: 'success',
            results: 2,
            data: { dailyActiveUsers: dauRows }
        })
    })

    test('AN-DAU-002 cache hit returns cached DAU and skips aggregation', async () => {
        client.get.mockResolvedValue(JSON.stringify(dauRows))

        const response = await request(app)
            .get('/api/v1/analytics/dau')
            .query({ projectId })

        expect(Event.aggregate).not.toHaveBeenCalled()
        expect(client.set).not.toHaveBeenCalled()
        expect(response.status).toBe(200)
        expect(response.body.data.dailyActiveUsers).toEqual(dauRows)
    })

    test('AN-DAU-003 invalid projectId returns HTTP 400 before cache lookup completes usefully', async () => {
        const response = await request(app)
            .get('/api/v1/analytics/dau')
            .query({ projectId: 'bad-id' })

        expect(response.status).toBe(400)
        expect(response.body.status).toBe('fail')
        expect(Event.aggregate).not.toHaveBeenCalled()
    })
})
