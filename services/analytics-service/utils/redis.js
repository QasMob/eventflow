const { Redis } = require('ioredis')

function createClient() {
    if (process.env.NODE_ENV === 'test' && !process.env.REDIS_URL) {
        return {
            get: async () => null,
            set: async () => 'OK',
            quit: async () => {},
            disconnect: () => {}
        }
    }

    return new Redis(process.env.REDIS_URL || 'redis://localhost:6379')
}

const client = createClient()

module.exports = client
