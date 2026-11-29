const { Router } = require('express');

const router = Router();

const producenciController = require('../controllers/producenciController.js');

router.get('/', producenciController.getIndexPage);
router.post('/', producenciController.addProducent);
router.get('/:id', producenciController.getProducentPage);

module.exports = router;
