describe('redis client factory in test mode', () => {
    test('AN-REDIS-001 test stub get/set/quit do not require a live Redis process', async () => {
        jest.resetModules()
        process.env.NODE_ENV = 'test'
        delete process.env.REDIS_URL
        const client = require('../utils/redis')

        await expect(client.get('missing')).resolves.toBeNull()
        await expect(client.set('k', 'v', 'EX', 3600)).resolves.toBe('OK')
        await expect(client.quit()).resolves.toBeUndefined()
    })
})
