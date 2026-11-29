const filamenty = require('../data/filamenty.js');
const nodemailer = require('nodemailer');

exports.getFilamentyPage = (req, res) => {
  const temperature = Number(req.query.temperatura);
  const filteredFilamenty = Number.isFinite(temperature) && req.query.temperatura !== ''
    ? filamenty.filter((filament) => temperature >= filament.nozzleMin && temperature <= filament.nozzleMax)
    : filamenty;

  res.render('filamenty', {
    title: 'Filamenty',
    filamenty: filteredFilamenty,
    temperature: req.query.temperatura || '',
    emailStatus: req.query.email || ''
  });
};

exports.addFilament = (req, res) => {
  const nozzleMin = Number(req.body.nozzleMin);
  const nozzleMax = Number(req.body.nozzleMax);

  if (!req.body.material || !Number.isFinite(nozzleMin) || !Number.isFinite(nozzleMax)
    || nozzleMin > nozzleMax) {
    return res.status(400).send('Podaj nazwę materiału oraz poprawny zakres temperatury dyszy.');
  }

  filamenty.push({
    material: req.body.material,
    nozzleMin,
    nozzleMax,
    bedTemperature: req.body.bedTemperature || 'Nie podano',
    properties: req.body.properties || 'Nie podano',
    application: req.body.application || 'Nie podano'
  });

  return res.redirect('/filamenty');
};

exports.getJson = (req, res) => {
  res.json(filamenty);
};

exports.exportJson = (req, res) => {
  res.attachment('filamenty.json');
  res.send(JSON.stringify(filamenty, null, 2));
};

exports.importJson = (req, res) => {
  const importedFilamenty = req.body;

  if (!Array.isArray(importedFilamenty)) {
    return res.status(400).json({ error: 'Plik JSON musi zawierać tablicę filamentów.' });
  }

  const isValid = importedFilamenty.every((filament) => {
    const nozzleMin = Number(filament.nozzleMin);
    const nozzleMax = Number(filament.nozzleMax);
    return filament && typeof filament.material === 'string' && filament.material.trim()
      && Number.isFinite(nozzleMin) && Number.isFinite(nozzleMax) && nozzleMin <= nozzleMax;
  });

  if (!isValid) {
    return res.status(400).json({
      error: 'Każdy filament musi mieć nazwę oraz poprawny zakres temperatury dyszy.'
    });
  }

  filamenty.splice(0, filamenty.length, ...importedFilamenty.map((filament) => ({
    material: filament.material.trim(),
    nozzleMin: Number(filament.nozzleMin),
    nozzleMax: Number(filament.nozzleMax),
    bedTemperature: filament.bedTemperature || 'Nie podano',
    properties: filament.properties || 'Nie podano',
    application: filament.application || 'Nie podano'
  })));

  return res.json({ message: 'Dane zostały zaimportowane.', count: filamenty.length });
};

exports.sendJsonByEmail = async (req, res) => {
  const recipient = req.body.email;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(recipient || '')) {
    return res.redirect('/filamenty?email=invalid');
  }

  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return res.redirect('/filamenty?email=not-configured');
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: recipient,
      subject: 'Eksport filamentów JSON',
      text: 'W załączniku znajduje się eksport danych filamentów w formacie JSON.',
      attachments: [{
        filename: 'filamenty.json',
        content: JSON.stringify(filamenty, null, 2),
        contentType: 'application/json'
      }]
    });
  } catch {
    return res.redirect('/filamenty?email=failed');
  }

  return res.redirect('/filamenty?email=sent');
};