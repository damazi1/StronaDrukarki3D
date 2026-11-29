const { Router } = require('express');

const router = Router();

const filamentyController = require('../controllers/filamentyController');

router.get('/json', filamentyController.getJson);
router.get('/export', filamentyController.exportJson);
router.post('/import', filamentyController.importJson);
router.post('/email', filamentyController.sendJsonByEmail);
router.get('/', filamentyController.getFilamentyPage);
router.post('/', filamentyController.addFilament);

module.exports = router;
