const request = require('supertest')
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

describe('Funnel and retention analytics', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        client.get.mockResolvedValue(null)
        client.set.mockResolvedValue('OK')
    })

    test('AN-FUNNEL-001 cache miss counts distinct users per step', async () => {
        Event.aggregate
            .mockResolvedValueOnce([{ users: 10 }])
            .mockResolvedValueOnce([{ users: 4 }])
            .mockResolvedValueOnce([])

        const response = await request(app)
            .get('/api/v1/analytics/funnel-analytics')
            .query({ projectId, steps: 'Visited Homepage,Registered,Uploaded Resume' })

        expect(Event.aggregate).toHaveBeenCalledTimes(3)
        expect(client.set).toHaveBeenCalledWith(
            `funnel:${projectId}:Visited Homepage,Registered,Uploaded Resume`,
            JSON.stringify([
                { step: 'Visited Homepage', users: 10 },
                { step: 'Registered', users: 4 },
                { step: 'Uploaded Resume', users: 0 }
            ]),
            'EX',
            3600
        )
        expect(response.status).toBe(200)
        expect(response.body.data.totalFunnelAnalytics).toEqual([
            { step: 'Visited Homepage', users: 10 },
            { step: 'Registered', users: 4 },
            { step: 'Uploaded Resume', users: 0 }
        ])
    })

    test('AN-FUNNEL-003 missing steps returns HTTP 400', async () => {
        const response = await request(app)
            .get('/api/v1/analytics/funnel-analytics')
            .query({ projectId })

        expect(response.status).toBe(400)
        expect(response.body.status).toBe('fail')
    })

    test('AN-FUNNEL-002 cache hit returns cached funnel and skips aggregation', async () => {
        const cached = [{ step: 'Visited Homepage', users: 10 }]
        client.get.mockResolvedValue(JSON.stringify(cached))

        const response = await request(app)
            .get('/api/v1/analytics/funnel-analytics')
            .query({ projectId, steps: 'Visited Homepage' })

        expect(Event.aggregate).not.toHaveBeenCalled()
        expect(response.body.data.totelFunnelAnalyticsCached).toEqual(cached)
        expect(response.status).toBe(200)
    })

    test('AN-RET-001 cache miss stores retention aggregation with EX 3600', async () => {
        const retention = [{ totalUsers: 2, day1Returned: 1, day7Returned: 0, day30Returned: 0 }]
        Event.aggregate.mockResolvedValue(retention)

        const response = await request(app)
            .get('/api/v1/analytics/retention')
            .query({ projectId })

        expect(client.get).toHaveBeenCalledWith(`retention:${projectId}`)
        expect(Event.aggregate).toHaveBeenCalledTimes(1)
        expect(client.set).toHaveBeenCalledWith(
            `retention:${projectId}`,
            JSON.stringify(retention),
            'EX',
            3600
        )
        expect(response.status).toBe(200)
        expect(response.body.data.retentionAnalytics).toEqual(retention)
    })

    test('AN-RET-003 invalid projectId returns HTTP 400', async () => {
        const response = await request(app)
            .get('/api/v1/analytics/retention')
            .query({ projectId: 'nope' })

        expect(response.status).toBe(400)
        expect(response.body.status).toBe('fail')
        expect(Event.aggregate).not.toHaveBeenCalled()
    })

    test('AN-RET-002 cache hit returns cached retention payload', async () => {
        const cached = [{ totalUsers: 1 }]
        client.get.mockResolvedValue(JSON.stringify(cached))

        const response = await request(app)
            .get('/api/v1/analytics/retention')
            .query({ projectId })

        expect(Event.aggregate).not.toHaveBeenCalled()
        expect(response.body.data.retentionAnalyticsCached).toEqual(cached)
    })
})
