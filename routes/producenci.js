const { Router } = require('express');

const router = Router();

const producenciController = require('../controllers/producenciController.js');

router.get('/', producenciController.getIndexPage);
router.post('/', producenciController.addProducent);
// Musi być przed '/:id', inaczej "skrypt" zostałby potraktowany jako ID producenta
router.get('/skrypt', producenciController.getSkryptPage);
router.get('/:id', producenciController.getProducentPage);

module.exports = router;
