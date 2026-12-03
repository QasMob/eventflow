async function waitUntil(predicate, options = {}) {
    const timeout = options.timeout ?? 8000
    const interval = options.interval ?? 50
    const message = options.message ?? 'condition not met'
    const started = Date.now()

    while (Date.now() - started < timeout) {
        if (await predicate()) {
            return
        }
        await new Promise((resolve) => setTimeout(resolve, interval))
    }

    throw new Error(`Timed out after ${timeout}ms: ${message}`)
}

module.exports = { waitUntil }
