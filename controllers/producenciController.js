const httpErrors = require('http-errors');
const { redisClient } = require('../db/redis.js');

const POLA_LISTA = ['Nazwa', 'Kraj', 'Miasto', 'StronaWWW'];
const POLA_SZCZEGOLY = ['Nazwa', 'Kraj', 'Miasto', 'RokZalozenia', 'StronaWWW', 'Opis'];

const KRAJ_PREFIX = 'Producenci:Kraj:';

// Zwraca nazwy wszystkich kluczy pasujących do wzorca
// SCAN zamiast KEYS - nie blokuje serwera Redis przy dużej liczbie kluczy
async function scanKeys(pattern) {
  const keys = [];
  for await (const batch of redisClient.scanIterator({ MATCH: pattern, COUNT: 100 })) {
    keys.push(...batch);
  }
  return keys;
}

// Lista krajów ze zbiorów Producenci:Kraj:<kraj> wraz z liczbą producentów (SCARD)
async function getKraje() {
  const keys = await scanKeys(`${KRAJ_PREFIX}*`);
  const counts = await Promise.all(keys.map((key) => redisClient.sCard(key)));

  return keys
    .map((key, i) => ({ nazwa: key.slice(KRAJ_PREFIX.length), liczba: counts[i] }))
    .sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'));
}

// ID producentów: z danego kraju (SMEMBERS) albo wszystkich (klucze Producent:<id>:Nazwa)
async function getProducenciIds(kraj) {
  if (kraj) {
    const members = await redisClient.sMembers(`${KRAJ_PREFIX}${kraj}`);
    return members.map(Number);
  }

  const keys = await scanKeys('Producent:*:Nazwa');
  return keys.map((key) => Number(key.split(':')[1]));
}

// Pobiera dane producentów z kluczy Producent:<id>:<Pole>
async function getProducenci(kraj) {
  const ids = await getProducenciIds(kraj);

  if (ids.length === 0) {
    return [];
  }

  ids.sort((a, b) => a - b);

  // Jedno zapytanie MGET dla wszystkich pól wszystkich producentów
  const keys = ids.flatMap((id) => POLA_LISTA.map((pole) => `Producent:${id}:${pole}`));
  const values = await redisClient.mGet(keys);

  return ids.map((id, i) => {
    const [nazwa, kraj, miasto, stronaWWW] = values.slice(i * POLA_LISTA.length, (i + 1) * POLA_LISTA.length);
    return {
      id, nazwa, kraj, miasto, stronaWWW
    };
  });
}

// Pobiera szczegóły jednego producenta wraz z listą jego filamentów
async function getProducent(id) {
  const [values, filamenty] = await Promise.all([
    redisClient.mGet(POLA_SZCZEGOLY.map((pole) => `Producent:${id}:${pole}`)),
    redisClient.lRange(`Producent:${id}:Filamenty`, 0, -1)
  ]);

  const [nazwa, kraj, miasto, rokZalozenia, stronaWWW, opis] = values;
  if (nazwa === null) {
    return null;
  }

  return {
    id, nazwa, kraj, miasto, rokZalozenia, stronaWWW, opis, filamenty
  };
}

exports.getIndexPage = async (req, res, next) => {
  try {
    const kraje = await getKraje();
    // Filtrujemy tylko po krajach, które istnieją w bazie
    const kraj = kraje.some((k) => k.nazwa === req.query.kraj) ? req.query.kraj : '';
    const producenci = await getProducenci(kraj);

    res.render('producenci', {
      title: 'Producenci',
      producenci,
      kraje,
      wybranyKraj: kraj,
      liczbaWszystkich: kraje.reduce((suma, k) => suma + k.liczba, 0)
    });
  } catch (err) {
    next(err);
  }
};

exports.getProducentPage = async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return next(httpErrors(404, 'Nie znaleziono producenta'));
  }

  try {
    const producent = await getProducent(id);
    if (!producent) {
      return next(httpErrors(404, 'Nie znaleziono producenta'));
    }

    return res.render('producent', {
      title: producent.nazwa,
      producent
    });
  } catch (err) {
    return next(err);
  }
};
