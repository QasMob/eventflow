const jwt = require('jsonwebtoken')
const { authCheck } = require('../middleware/auth')

jest.mock('jsonwebtoken')

function mockRes() {
    const res = {}
    res.status = jest.fn().mockReturnValue(res)
    res.json = jest.fn().mockReturnValue(res)
    return res
}

describe('JWT authCheck middleware', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    test('EV-JWT-001 missing jwt cookie returns HTTP 401', async () => {
        const req = { cookies: {} }
        const res = mockRes()
        const next = jest.fn()

        await authCheck(req, res, next)

        expect(res.status).toHaveBeenCalledWith(401)
        expect(res.json).toHaveBeenCalledWith({
            status: 'fail',
            message: 'Failure to indentify token'
        })
        expect(next).not.toHaveBeenCalled()
    })

    test('EV-JWT-002 valid token attaches payload and calls next', async () => {
        jwt.verify.mockReturnValue({ id: 'user-123' })
        const req = { cookies: { jwt: 'good.token' } }
        const res = mockRes()
        const next = jest.fn()

        await authCheck(req, res, next)

        expect(jwt.verify).toHaveBeenCalledWith('good.token', process.env.JWT_SECRET)
        expect(req.user).toEqual({ id: 'user-123' })
        expect(next).toHaveBeenCalledTimes(1)
    })

    test('EV-JWT-003 invalid token returns HTTP 401', async () => {
        jwt.verify.mockImplementation(() => {
            throw new Error('invalid signature')
        })
        const req = { cookies: { jwt: 'bad.token' } }
        const res = mockRes()
        const next = jest.fn()

        await authCheck(req, res, next)

        expect(res.status).toHaveBeenCalledWith(401)
        expect(next).not.toHaveBeenCalled()
    })
})
