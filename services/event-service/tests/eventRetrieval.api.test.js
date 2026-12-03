const request = require('supertest')
const Project = require('../models/Project')
const Event = require('../models/Event')
const app = require('../app')
const { mockEventFindChain } = require('./helpers/eventFindChain')

jest.mock('../models/Project')
jest.mock('../models/Event')

const validProject = {
    _id: 'proj-alpha',
    apiKey: 'pk_alpha'
}

describe('Event retrieval API', () => {
    let chain

    beforeEach(() => {
        jest.clearAllMocks()
        Project.findOne.mockResolvedValue(validProject)
        chain = mockEventFindChain([])
        Event.find.mockReturnValue(chain)
    })

    test('EV-GET-001 unfiltered listing scopes to the authenticated project and uses default pagination', async () => {
        const events = [{ eventName: 'page_view', userId: 'u1' }]
        chain.limit.mockResolvedValue(events)

        const response = await request(app)
            .get('/api/v1/events')
            .set('x-api-key', validProject.apiKey)

        expect(Event.find).toHaveBeenCalledWith({ projectId: validProject._id })
        expect(Object.prototype.hasOwnProperty.call(Event.find.mock.calls[0][0], 'eventName')).toBe(false)
        expect(Object.prototype.hasOwnProperty.call(Event.find.mock.calls[0][0], 'userId')).toBe(false)
        expect(chain.sort).toHaveBeenCalledWith('-timestamp')
        expect(chain.skip).toHaveBeenCalledWith(0)
        expect(chain.limit).toHaveBeenCalledWith(10)
        expect(response.status).toBe(200)
        expect(response.body).toEqual({
            status: 'success',
            page: 1,
            results: 1,
            data: { events }
        })
    })

    test('EV-GET-002 filters by eventName', async () => {
        await request(app)
            .get('/api/v1/events')
            .query({ eventName: 'signup' })
            .set('x-api-key', validProject.apiKey)

        expect(Event.find).toHaveBeenCalledWith({
            projectId: validProject._id,
            eventName: 'signup'
        })
    })

    test('EV-GET-003 filters by userId', async () => {
        await request(app)
            .get('/api/v1/events')
            .query({ userId: 'user-42' })
            .set('x-api-key', validProject.apiKey)

        expect(Event.find).toHaveBeenCalledWith({
            projectId: validProject._id,
            userId: 'user-42'
        })
    })

    test('EV-GET-004 applies a timestamp range when both startDate and endDate are present', async () => {
        await request(app)
            .get('/api/v1/events')
            .query({ startDate: '2026-01-01', endDate: '2026-01-31' })
            .set('x-api-key', validProject.apiKey)

        expect(Event.find).toHaveBeenCalledWith({
            projectId: validProject._id,
            timestamp: {
                $gte: new Date('2026-01-01'),
                $lte: new Date('2026-01-31')
            }
        })
    })

    test('EV-GET-005 ignores a partial date range (startDate without endDate)', async () => {
        await request(app)
            .get('/api/v1/events')
            .query({ startDate: '2026-01-01' })
            .set('x-api-key', validProject.apiKey)

        expect(Event.find).toHaveBeenCalledWith({ projectId: validProject._id })
    })

    test('EV-GET-006 page 2 with limit 5 skips the first five documents', async () => {
        const response = await request(app)
            .get('/api/v1/events')
            .query({ page: 2, limit: 5 })
            .set('x-api-key', validProject.apiKey)

        expect(chain.skip).toHaveBeenCalledWith(5)
        expect(chain.limit).toHaveBeenCalledWith('5')
        expect(response.status).toBe(200)
        expect(response.body.page).toBe('2')
    })

    test('EV-GET-007 empty result set returns HTTP 200 with results 0', async () => {
        chain.limit.mockResolvedValue([])

        const response = await request(app)
            .get('/api/v1/events')
            .set('x-api-key', validProject.apiKey)

        expect(response.status).toBe(200)
        expect(response.body.results).toBe(0)
        expect(response.body.data.events).toEqual([])
    })

    test('EV-GET-008 uses a caller-supplied sort string', async () => {
        await request(app)
            .get('/api/v1/events')
            .query({ sort: 'timestamp' })
            .set('x-api-key', validProject.apiKey)

        expect(chain.sort).toHaveBeenCalledWith('timestamp')
    })

    test('EV-GET-009 Event.find rejection returns HTTP 400 bad request', async () => {
        chain.limit.mockRejectedValue(new Error('query failed'))

        const response = await request(app)
            .get('/api/v1/events')
            .set('x-api-key', validProject.apiKey)

        expect(response.status).toBe(400)
        expect(response.body).toEqual({
            status: 'fail',
            message: 'bad request'
        })
    })
})
