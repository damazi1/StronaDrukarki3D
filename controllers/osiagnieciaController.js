const osiagniecia = require('../data/osiagniecia.js');

exports.getIndexPage = (req, res) => {
  const dateFrom = req.query.od || '';
  const dateTo = req.query.do || '';
  const hasValidRange = (!dateFrom || /^\d{4}-\d{2}-\d{2}$/.test(dateFrom))
    && (!dateTo || /^\d{4}-\d{2}-\d{2}$/.test(dateTo));
  const filteredOsiagniecia = hasValidRange
    ? osiagniecia.filter((achievement) => (!dateFrom || achievement.date >= dateFrom)
      && (!dateTo || achievement.date <= dateTo))
    : osiagniecia;

  res.render('osiagniecia', {
    title: 'Osiągnięcia',
    osiagniecia: filteredOsiagniecia,
    dateFrom,
    dateTo
  });
};