const { validate } = require('../middleware/validate')
const { validationResult } = require('express-validator')

jest.mock('express-validator', () => ({
    validationResult: jest.fn()
}))

function mockRes() {
    const res = {}
    res.status = jest.fn().mockReturnValue(res)
    res.json = jest.fn().mockReturnValue(res)
    return res
}

describe('validate middleware', () => {
    test('EV-VAL-001 calls next when there are no validation errors', async () => {
        validationResult.mockReturnValue({ isEmpty: () => true, array: () => [] })
        const req = {}
        const res = mockRes()
        const next = jest.fn()

        await validate(req, res, next)

        expect(next).toHaveBeenCalledTimes(1)
        expect(res.status).not.toHaveBeenCalled()
    })

    test('EV-VAL-002 returns HTTP 400 with the validator error array when invalid', async () => {
        const errors = [{ path: 'userId', msg: 'Invalid value' }]
        validationResult.mockReturnValue({
            isEmpty: () => false,
            array: () => errors
        })
        const req = {}
        const res = mockRes()
        const next = jest.fn()

        await validate(req, res, next)

        expect(res.status).toHaveBeenCalledWith(400)
        expect(res.json).toHaveBeenCalledWith(errors)
        expect(next).not.toHaveBeenCalled()
    })
})
