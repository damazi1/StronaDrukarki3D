const { createClient } = require('redis');

const MAX_RECONNECT_ATTEMPTS = 5;

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379/1',
  socket: {
    // Ponawiaj połączenie co 500 ms, po 5 nieudanych próbach przerwij
    reconnectStrategy: (retries) => (retries >= MAX_RECONNECT_ATTEMPTS
      ? new Error('Przekroczono limit prób połączenia z Redis')
      : 500)
  }
});

/* eslint no-console: 0 */
redisClient.on('error', (err) => {
  console.error('Błąd połączenia z Redis:', err.message || err.code);
});

async function connectRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
    console.log('Połączono z Redis (db1)');
  }
  return redisClient;
}

module.exports = { redisClient, connectRedis };
