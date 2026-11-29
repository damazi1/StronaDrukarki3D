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

// Wszystkie filamenty (id + nazwa) - do listy wyboru w formularzu
async function getFilamenty() {
  const ids = (await redisClient.sMembers('Filamenty:Wszystkie')).map(Number).sort((a, b) => a - b);
  if (ids.length === 0) {
    return [];
  }
  const nazwy = await redisClient.mGet(ids.map((id) => `Filament:${id}:Nazwa`));
  return ids
    .map((id, i) => ({ id, nazwa: nazwy[i] }))
    .filter((f) => f.nazwa !== null);
}

// Renderuje listę producentów (z filtrem po kraju) i formularz dodawania
async function renderProducenci(res, { kraj: krajFiltr = '', formularz = {}, bledy = [] } = {}) {
  const [kraje, filamenty] = await Promise.all([getKraje(), getFilamenty()]);
  // Filtrujemy tylko po krajach, które istnieją w bazie
  const kraj = kraje.some((k) => k.nazwa === krajFiltr) ? krajFiltr : '';
  const producenci = await getProducenci(kraj);

  res.status(bledy.length ? 400 : 200).render('producenci', {
    title: 'Producenci',
    producenci,
    kraje,
    wybranyKraj: kraj,
    liczbaWszystkich: kraje.reduce((suma, k) => suma + k.liczba, 0),
    filamenty,
    formularz,
    bledy
  });
}

exports.getIndexPage = async (req, res, next) => {
  try {
    await renderProducenci(res, { kraj: req.query.kraj });
  } catch (err) {
    next(err);
  }
};

// Adres musi dać się sparsować jako URL z protokołem http/https i nazwą hosta
// (akceptuje m.in. https://example.com oraz http://localhost:3000/)
function poprawnyAdresWWW(adres) {
  try {
    const url = new URL(adres);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '';
  } catch {
    return false;
  }
}

// Odczytuje i sprawdza dane z formularza; zwraca { dane, bledy }
function walidujProducenta(body, filamentyWBazie, nazwyProducentow) {
  const tekst = (wartosc) => (typeof wartosc === 'string' ? wartosc.trim() : '');
  const dane = {
    nazwa: tekst(body.nazwa),
    kraj: tekst(body.kraj),
    miasto: tekst(body.miasto),
    rokZalozenia: tekst(body.rokZalozenia),
    stronaWWW: tekst(body.stronaWWW),
    opis: tekst(body.opis),
    // Jeden zaznaczony checkbox to string, kilka - tablica
    filamenty: [].concat(body.filamenty || []).filter((f) => typeof f === 'string')
  };
  const bledy = [];
  const rokBiezacy = new Date().getFullYear();
  const rok = Number(dane.rokZalozenia);

  if (!dane.nazwa || dane.nazwa.length > 60) {
    bledy.push('Podaj nazwę producenta (maksymalnie 60 znaków).');
  } else if (nazwyProducentow.some((n) => n.toLowerCase() === dane.nazwa.toLowerCase())) {
    bledy.push(`Producent „${dane.nazwa}” już istnieje w bazie.`);
  }

  // Kraj jest częścią nazwy klucza Producenci:Kraj:<kraj>, więc dopuszczamy tylko litery, spacje i myślniki
  if (!/^[\p{L}][\p{L} -]{1,39}$/u.test(dane.kraj)) {
    bledy.push('Podaj kraj (2-40 znaków, tylko litery, spacje i myślniki).');
  }

  if (!dane.miasto || dane.miasto.length > 60) {
    bledy.push('Podaj miasto (maksymalnie 60 znaków).');
  }

  if (!Number.isInteger(rok) || rok < 1900 || rok > rokBiezacy) {
    bledy.push(`Rok założenia musi być liczbą całkowitą z zakresu 1900-${rokBiezacy}.`);
  }

  if (dane.stronaWWW && !poprawnyAdresWWW(dane.stronaWWW)) {
    bledy.push('Podaj poprawny adres strony WWW zaczynający się od http:// lub https://.');
  }

  if (dane.opis.length > 500) {
    bledy.push('Opis może mieć maksymalnie 500 znaków.');
  }

  const nazwyFilamentow = new Set(filamentyWBazie.map((f) => f.nazwa));
  if (dane.filamenty.length === 0) {
    bledy.push('Zaznacz co najmniej jeden filament.');
  } else if (dane.filamenty.some((f) => !nazwyFilamentow.has(f))) {
    bledy.push('Wybrano filament, którego nie ma w bazie.');
  }

  return { dane, bledy };
}

exports.addProducent = async (req, res, next) => {
  try {
    const [filamentyWBazie, producenci] = await Promise.all([getFilamenty(), getProducenci()]);
    const { dane, bledy } = walidujProducenta(req.body, filamentyWBazie, producenci.map((p) => p.nazwa));

    if (bledy.length) {
      return await renderProducenci(res, { formularz: dane, bledy });
    }

    const filamentId = new Map(filamentyWBazie.map((f) => [f.nazwa, f.id]));
    // Kolejne ID pobieramy PRZED transakcją - wewnątrz MULTI nie da się użyć wyniku INCR
    const id = await redisClient.incr('Producent:LicznikId');
    const klucz = `Producent:${id}:`;

    // MULTI: wszystkie zapisy wykonają się razem, bez przeplatania z poleceniami innych klientów
    const transakcja = redisClient.multi()
      .set(`${klucz}Nazwa`, dane.nazwa)
      .set(`${klucz}Kraj`, dane.kraj)
      .set(`${klucz}Miasto`, dane.miasto)
      .set(`${klucz}RokZalozenia`, dane.rokZalozenia)
      .rPush(`${klucz}Filamenty`, dane.filamenty)
      .sAdd('Producenci:Wszyscy', String(id))
      .sAdd(`Producenci:Kraj:${dane.kraj}`, String(id));

    if (dane.stronaWWW) {
      transakcja.set(`${klucz}StronaWWW`, dane.stronaWWW);
    }
    if (dane.opis) {
      transakcja.set(`${klucz}Opis`, dane.opis);
    }
    // Relacja w drugą stronę: filament -> producenci
    dane.filamenty.forEach((nazwaFilamentu) => {
      transakcja.sAdd(`Filament:${filamentId.get(nazwaFilamentu)}:Producenci`, dane.nazwa);
    });

    await transakcja.exec();

    return res.redirect(`/producenci/${id}?dodano=1`);
  } catch (err) {
    return next(err);
  }
};

// Strona wyszukiwania producentów funkcją Lua producenci_rok (db/druk3d.lua)
exports.getSkryptPage = async (req, res, next) => {
  const tekst = (wartosc) => (typeof wartosc === 'string' ? wartosc.trim() : '');
  const formularz = {
    rokOd: tekst(req.query.rokOd),
    rokDo: tekst(req.query.rokDo),
    kraj: tekst(req.query.kraj) || 'Polska'
  };
  // Formularz wysłany = w adresie są parametry wyszukiwania
  const wyslano = 'rokOd' in req.query || 'rokDo' in req.query;
  const bledy = [];
  let wyniki = null;
  let polecenie = '';

  try {
    const kraje = await getKraje();

    if (wyslano) {
      const rokOd = Number(formularz.rokOd);
      const rokDo = Number(formularz.rokDo);
      if (!Number.isInteger(rokOd) || !Number.isInteger(rokDo) || formularz.rokOd === '' || formularz.rokDo === '') {
        bledy.push('Podaj rok od i rok do jako liczby całkowite.');
      }
      if (!/^[\p{L}][\p{L} -]{1,39}$/u.test(formularz.kraj)) {
        bledy.push('Podaj kraj (2-40 znaków, tylko litery, spacje i myślniki).');
      }

      if (bledy.length === 0) {
        const args = [String(rokOd), String(rokDo), formularz.kraj];
        polecenie = `FCALL producenci_rok 0 ${args.join(' ')}`;
        // FCALL_RO - funkcja ma flagę no-writes, więc może działać w trybie tylko do odczytu
        const odpowiedz = await redisClient.fCallRo('producenci_rok', { arguments: args });
        wyniki = odpowiedz.map(([id, nazwa, miasto, rokZalozenia]) => ({
          id, nazwa, miasto, rokZalozenia
        }));
      }
    }

    return res.status(bledy.length ? 400 : 200).render('producenci-skrypt', {
      title: 'Filtrowanie skryptem',
      kraje,
      formularz,
      bledy,
      wyniki,
      polecenie
    });
  } catch (err) {
    return next(err);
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
      producent,
      dodano: req.query.dodano === '1'
    });
  } catch (err) {
    return next(err);
  }
};
