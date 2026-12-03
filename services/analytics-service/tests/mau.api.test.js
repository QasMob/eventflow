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
const mauRows = [{ _id: '2026-01', count: 2 }]

describe('Monthly active users analytics', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        client.get.mockResolvedValue(null)
        client.set.mockResolvedValue('OK')
        Event.aggregate.mockResolvedValue(mauRows)
    })

    test('AN-MAU-001 cache miss aggregates and caches with EX 3600', async () => {
        const response = await request(app)
            .get('/api/v1/analytics/mau')
            .query({ projectId })

        expect(client.get).toHaveBeenCalledWith(`mau:${projectId}`)
        expect(Event.aggregate.mock.calls[0][0][0].$match.projectId)
            .toEqual(new mongoose.Types.ObjectId(projectId))
        expect(client.set).toHaveBeenCalledWith(
            `mau:${projectId}`,
            JSON.stringify(mauRows),
            'EX',
            3600
        )
        expect(response.status).toBe(200)
        expect(response.body.data.monthlyActiveUsers).toEqual(mauRows)
    })

    test('AN-MAU-003 invalid projectId returns HTTP 400', async () => {
        const response = await request(app)
            .get('/api/v1/analytics/mau')
            .query({ projectId: 'bad' })

        expect(response.status).toBe(400)
        expect(response.body.status).toBe('fail')
        expect(Event.aggregate).not.toHaveBeenCalled()
    })

    test('AN-MAU-002 cache hit skips aggregation', async () => {
        client.get.mockResolvedValue(JSON.stringify(mauRows))

        const response = await request(app)
            .get('/api/v1/analytics/mau')
            .query({ projectId })

        expect(Event.aggregate).not.toHaveBeenCalled()
        expect(response.status).toBe(200)
        expect(response.body.data.monthlyActiveUsers).toEqual(mauRows)
    })
})
