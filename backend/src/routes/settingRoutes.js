const express = require('express');
const SettingController = require('../controllers/settingController');

const router = express.Router();

router.get('/', SettingController.getSettings);
router.patch('/', SettingController.updateSettings);

module.exports = router;
