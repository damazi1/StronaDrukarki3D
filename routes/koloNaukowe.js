const { Router } = require('express');

const router = Router();

const koloNaukoweController = require('../controllers/koloNaukoweController');

router.get('/', koloNaukoweController.getIndexPage);

module.exports = router;
