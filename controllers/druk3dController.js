exports.getIndexPage = (req, res) => {
  res.render('druk3d', {
    title: 'Druk 3D',
    currentPage: 'Druk3D'
  });
};