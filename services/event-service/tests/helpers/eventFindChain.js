function mockEventFindChain(resolvedValue = []) {
    const chain = {
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue(resolvedValue)
    }
    return chain
}

module.exports = { mockEventFindChain }
