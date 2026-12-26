/** Serves the built game. A tiny file so `npm start` works the same on Windows, macOS and Linux. */
process.env.NODE_ENV = 'production';
await import('../server');
