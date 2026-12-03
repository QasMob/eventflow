const request = require('supertest')

jest.mock('../utils/redis', () => ({
    get: jest.fn(),
    set: jest.fn(),
    quit: jest.fn()
}))

const app = require('../app')

describe('Analytics health endpoint', () => {
    test('AN-HEALTH-001 GET /api/v1/analytics/health returns HTTP 200', async () => {
        const response = await request(app).get('/api/v1/analytics/health')

        expect(response.status).toBe(200)
        expect(response.body).toEqual({
            status: 'success',
            message: 'api health endpoint'
        })
    })

    test('AN-HEALTH-002 unknown routes return HTTP 404', async () => {
        const response = await request(app).get('/api/v1/analytics/not-a-route')

        expect(response.status).toBe(404)
        expect(response.body).toEqual({
            status: 'fail',
            message: 'Route not found'
        })
    })
})
