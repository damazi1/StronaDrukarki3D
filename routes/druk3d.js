const { Router } = require('express');

const router = Router();

const druk3dController = require('../controllers/druk3dController');

router.get('/', druk3dController.getIndexPage);

module.exports = router;
