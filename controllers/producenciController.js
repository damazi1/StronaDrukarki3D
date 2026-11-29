const { redisClient } = require('../db/redis.js');

const POLA = ['Nazwa', 'Kraj', 'Miasto', 'StronaWWW'];

// Pobiera dane wszystkich producentów z kluczy Producent:<id>:<Pole>
async function getProducenci() {
  const ids = [];
  // SCAN zamiast KEYS - nie blokuje serwera Redis przy dużej liczbie kluczy
  for await (const batch of redisClient.scanIterator({ MATCH: 'Producent:*:Nazwa', COUNT: 100 })) {
    ids.push(...batch.map((key) => Number(key.split(':')[1])));
  }

  if (ids.length === 0) {
    return [];
  }

  ids.sort((a, b) => a - b);

  // Jedno zapytanie MGET dla wszystkich pól wszystkich producentów
  const keys = ids.flatMap((id) => POLA.map((pole) => `Producent:${id}:${pole}`));
  const values = await redisClient.mGet(keys);

  return ids.map((id, i) => {
    const [nazwa, kraj, miasto, stronaWWW] = values.slice(i * POLA.length, (i + 1) * POLA.length);
    return {
      id, nazwa, kraj, miasto, stronaWWW
    };
  });
}

exports.getIndexPage = async (req, res, next) => {
  try {
    const producenci = await getProducenci();
    res.render('producenci', {
      title: 'Producenci',
      producenci
    });
  } catch (err) {
    next(err);
  }
};
