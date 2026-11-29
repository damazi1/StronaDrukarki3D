#!lua name=druk3d

--[[
  Biblioteka funkcji Redis dla projektu Druk 3D.

  filamenty_filtruj(tempMin, trudnoscMax, cenaMax)
    Zwraca filamenty, które:
      - mają maksymalną temperaturę dyszy WIĘKSZĄ niż tempMin      (domyślnie 240 °C)
      - mają poziom trudności druku MNIEJSZY niż trudnoscMax       (domyślnie 3)
      - mają średnią cenę NIE WIĘKSZĄ niż cenaMax                  (domyślnie 150 PLN/kg)
    Wynik jest posortowany rosnąco po cenie. Każdy element to tablica:
      { id, nazwa, typ, temperaturaMax, poziomTrudnosci, sredniaCena }

  Wywołanie:
    redis-cli:  FCALL filamenty_filtruj 0 240 3 150
    Node.js:    await client.fCall('filamenty_filtruj', { arguments: ['240', '3', '150'] })
]]

-- Zamienia argument na liczbę; pusty argument daje wartość domyślną,
-- a niepoprawny (np. "abc") daje nil, który obsługujemy jako błąd
local function parametr(wartosc, domyslna)
  if wartosc == nil or wartosc == '' then
    return domyslna
  end
  return tonumber(wartosc)
end

local function filamenty_filtruj(keys, args)
  local tempMin = parametr(args[1], 240)
  local trudnoscMax = parametr(args[2], 3)
  local cenaMax = parametr(args[3], 150)

  if not tempMin or not trudnoscMax or not cenaMax then
    return redis.error_reply('Parametry tempMin, trudnoscMax i cenaMax muszą być liczbami')
  end

  local ids = redis.call('SMEMBERS', 'Filamenty:Wszystkie')
  local wynik = {}

  for _, id in ipairs(ids) do
    local klucz = 'Filament:' .. id .. ':'
    local dane = redis.call('MGET',
      klucz .. 'Nazwa',
      klucz .. 'Typ',
      klucz .. 'TemperaturaDyszyMax',
      klucz .. 'PoziomTrudnosci',
      klucz .. 'SredniaCena')

    -- MGET zwraca false dla brakujących kluczy - takie filamenty pomijamy
    local nazwa = dane[1]
    local typ = dane[2]
    local temperaturaMax = tonumber(dane[3])
    local trudnosc = tonumber(dane[4])
    local cena = tonumber(dane[5])

    if nazwa and temperaturaMax and trudnosc and cena then
      if temperaturaMax > tempMin and trudnosc < trudnoscMax and cena <= cenaMax then
        table.insert(wynik, { tonumber(id), nazwa, typ, temperaturaMax, trudnosc, cena })
      end
    end
  end

  -- Sortowanie po cenie (6. pole), przy równej cenie po nazwie
  table.sort(wynik, function(a, b)
    if a[6] == b[6] then
      return a[2] < b[2]
    end
    return a[6] < b[6]
  end)

  return wynik
end

--[[
  producenci_rok(rokOd, rokDo [, kraj])
    Zwraca producentów z danego kraju (domyślnie Polska), którzy założyli
    firmę w latach od rokOd do rokDo (włącznie). Jeśli rokOd > rokDo,
    lata są zamieniane miejscami.
    Wynik jest posortowany rosnąco po roku założenia. Każdy element to tablica:
      { id, nazwa, miasto, rokZalozenia }

  Wywołanie:
    redis-cli:  FCALL producenci_rok 0 2010 2015
                FCALL producenci_rok 0 2000 2020 Chiny
    Node.js:    await client.fCall('producenci_rok', { arguments: ['2010', '2015'] })
]]
local function producenci_rok(keys, args)
  local rokOd = tonumber(args[1])
  local rokDo = tonumber(args[2])
  local kraj = args[3]

  if not rokOd or not rokDo then
    return redis.error_reply('Podaj dwa lata jako liczby, np. FCALL producenci_rok 0 2010 2015')
  end

  if rokOd > rokDo then
    rokOd, rokDo = rokDo, rokOd
  end

  if kraj == nil or kraj == '' then
    kraj = 'Polska'
  end

  -- Zbiór Producenci:Kraj:<kraj> zawiera ID producentów z danego kraju
  local ids = redis.call('SMEMBERS', 'Producenci:Kraj:' .. kraj)
  local wynik = {}

  for _, id in ipairs(ids) do
    local klucz = 'Producent:' .. id .. ':'
    local dane = redis.call('MGET', klucz .. 'Nazwa', klucz .. 'Miasto', klucz .. 'RokZalozenia')

    local nazwa = dane[1]
    local miasto = dane[2]
    local rok = tonumber(dane[3])

    if nazwa and rok and rok >= rokOd and rok <= rokDo then
      table.insert(wynik, { tonumber(id), nazwa, miasto or '', rok })
    end
  end

  -- Sortowanie po roku założenia (4. pole), przy równym roku po nazwie
  table.sort(wynik, function(a, b)
    if a[4] == b[4] then
      return a[2] < b[2]
    end
    return a[4] < b[4]
  end)

  return wynik
end

redis.register_function{
  function_name = 'filamenty_filtruj',
  callback = filamenty_filtruj,
  flags = { 'no-writes' }
}

redis.register_function{
  function_name = 'producenci_rok',
  callback = producenci_rok,
  flags = { 'no-writes' }
}
