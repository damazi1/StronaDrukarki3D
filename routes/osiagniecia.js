const { Router } = require('express');

const router = Router();

const osiagnieciaController = require('../controllers/osiagnieciaController');

router.get('/', osiagnieciaController.getIndexPage);

module.exports = router;
