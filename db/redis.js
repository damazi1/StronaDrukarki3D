const fs = require('fs');
const path = require('path');
const { createClient } = require('redis');

const MAX_RECONNECT_ATTEMPTS = 5;

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379/1';

const redisClient = createClient({
  url: REDIS_URL,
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

// Wgrywa (lub podmienia) bibliotekę funkcji Lua z pliku db/druk3d.lua
async function loadRedisFunctions() {
  const code = fs.readFileSync(path.join(__dirname, 'druk3d.lua'), 'utf8');
  const library = await redisClient.functionLoad(code, { REPLACE: true });
  console.log(`Wczytano funkcje Redis z biblioteki: ${library}`);
}

async function connectRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
    console.log(`Połączono z Redis (${REDIS_URL})`);
    await loadRedisFunctions();
  }
  return redisClient;
}

module.exports = { redisClient, connectRedis };
