const request = require('supertest')
const app = require('../app')

describe('Health Check Endpoint', () => {
    test('EV-HEALTH-001 GET /api/v1/events/health returns HTTP 200 and the documented JSON body', async () => {
        const response = await request(app).get('/api/v1/events/health')

        expect(response.status).toBe(200)
        expect(response.body).toEqual({
            status: 'success',
            message: 'api health endpoint'
        })
    })

    test('EV-HEALTH-002 unknown routes return HTTP 404 with the fail payload', async () => {
        const response = await request(app).get('/api/v1/does-not-exist')

        expect(response.status).toBe(404)
        expect(response.body).toEqual({
            status: 'fail',
            message: 'Route not found'
        })
    })
})
