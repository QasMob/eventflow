module.exports = {
    testEnvironment: 'node',
    testMatch: ['**/tests/**/*.test.js'],
    collectCoverageFrom: [
        'app.js',
        'controllers/**/*.js',
        'middleware/**/*.js',
        'utils/**/*.js',
        'routes/**/*.js',
        'models/**/*.js',
        '!server.js'
    ],
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'text-summary', 'lcov', 'json-summary', 'html'],
    setupFiles: ['<rootDir>/tests/setupEnv.js'],
    restoreMocks: true,
    clearMocks: true
}
