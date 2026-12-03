const Project = require('../models/Project')
const { createProject, allProjects } = require('../controllers/projectController')

jest.mock('../models/Project')
jest.mock('nanoid', () => ({
    nanoid: () => 'fixednanoidvalue'
}))

function mockRes() {
    const res = {}
    res.status = jest.fn().mockReturnValue(res)
    res.json = jest.fn().mockReturnValue(res)
    return res
}

describe('projectController', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    test('EV-PROJ-001 createProject stores name, userId, and generated api key', async () => {
        const project = { name: 'Demo', userId: 'user-1', apiKey: 'pk_fixednanoidvalue' }
        Project.create.mockResolvedValue(project)
        const req = { body: { name: 'Demo' }, user: { id: 'user-1' } }
        const res = mockRes()

        await createProject(req, res, jest.fn())

        expect(Project.create).toHaveBeenCalledWith({
            name: 'Demo',
            userId: 'user-1',
            apiKey: 'pk_fixednanoidvalue'
        })
        expect(res.status).toHaveBeenCalledWith(201)
        expect(res.json).toHaveBeenCalledWith({
            status: 'success',
            data: { project }
        })
    })

    test('EV-PROJ-002 createProject returns HTTP 400 when persistence fails', async () => {
        Project.create.mockRejectedValue(new Error('validation'))
        const req = { body: { name: 'Demo' }, user: { id: 'user-1' } }
        const res = mockRes()

        await createProject(req, res, jest.fn())

        expect(res.status).toHaveBeenCalledWith(400)
        expect(res.json).toHaveBeenCalledWith({
            status: 'fail',
            message: 'Unable to create project'
        })
    })

    test('EV-PROJ-003 allProjects lists the caller projects with default pagination', async () => {
        const projects = [{ name: 'A' }]
        const query = Promise.resolve(projects)
        query.skip = jest.fn().mockReturnValue(query)
        query.limit = jest.fn().mockReturnValue(query)
        query.sort = jest.fn().mockReturnValue(query)
        Project.find.mockReturnValue(query)

        const req = { user: { id: 'user-1' }, query: {} }
        const res = mockRes()

        await allProjects(req, res, jest.fn())

        expect(Project.find).toHaveBeenCalledWith({ userId: 'user-1' })
        expect(query.skip).toHaveBeenCalledWith(0)
        expect(query.limit).toHaveBeenCalledWith(10)
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith({
            status: 'success',
            results: 1,
            page: 1,
            data: { projects }
        })
    })

    test('EV-PROJ-004 allProjects filters by name and sorts ascending', async () => {
        const projects = [{ name: 'Alpha' }]
        const query = Promise.resolve(projects)
        query.skip = jest.fn().mockReturnValue(query)
        query.limit = jest.fn().mockReturnValue(query)
        query.sort = jest.fn().mockReturnValue(query)
        Project.find.mockReturnValue(query)

        const req = { user: { id: 'user-1' }, query: { name: 'Alpha', sort: 'asc' } }
        const res = mockRes()

        await allProjects(req, res, jest.fn())

        expect(Project.find).toHaveBeenCalledWith({ userId: 'user-1', name: 'Alpha' })
        expect(query.sort).toHaveBeenCalledWith({ createdAt: 1 })
        expect(res.status).toHaveBeenCalledWith(200)
    })

    test('EV-PROJ-005 allProjects sorts descending', async () => {
        const projects = [{ name: 'Beta' }]
        const query = Promise.resolve(projects)
        query.skip = jest.fn().mockReturnValue(query)
        query.limit = jest.fn().mockReturnValue(query)
        query.sort = jest.fn().mockReturnValue(query)
        Project.find.mockReturnValue(query)

        const req = { user: { id: 'user-1' }, query: { sort: 'desc' } }
        const res = mockRes()

        await allProjects(req, res, jest.fn())

        expect(query.sort).toHaveBeenCalledWith({ createdAt: -1 })
    })

    test('EV-PROJ-006 allProjects returns HTTP 400 when listing fails', async () => {
        Project.find.mockImplementation(() => {
            throw new Error('query exploded')
        })
        const req = { user: { id: 'user-1' }, query: {} }
        const res = mockRes()

        await allProjects(req, res, jest.fn())

        expect(res.status).toHaveBeenCalledWith(400)
        expect(res.json).toHaveBeenCalledWith({
            status: 'fail',
            message: 'query exploded'
        })
    })
})

