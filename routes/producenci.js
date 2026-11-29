const { Router } = require('express');

const router = Router();

const producenciController = require('../controllers/producenciController');

router.get('/', producenciController.getIndexPage);

module.exports = router;
