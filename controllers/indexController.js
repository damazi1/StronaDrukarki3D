const filamenty = require('../data/filamenty.js');

exports.getIndexPage = (req, res) => {
  res.render('index', {
    title: 'Strona główna',
    filamenty
  });
};