const SettingModel = require('../models/settingModel');
const { successResponse, errorResponse } = require('../utils/apiResponse');

const SettingController = {
  /**
   * Get all public settings
   */
  async getSettings(req, res, next) {
    try {
      const settings = await SettingModel.getAllPublic();
      return successResponse(res, settings, 'ดึงข้อมูลการตั้งค่าสำเร็จ');
    } catch (err) {
      next(err);
    }
  },

  /**
   * Update app settings
   */
  async updateSettings(req, res, next) {
    try {
      const updates = req.body;
      if (!updates || typeof updates !== 'object') {
        return errorResponse(res, 'ข้อมูลการตั้งค่าไม่ถูกต้อง', 400);
      }

      const disallowedKeys = ['pin_hash'];
      const updatedKeys = [];

      for (const [key, value] of Object.entries(updates)) {
        if (disallowedKeys.includes(key)) {
          continue; // Block direct alteration of sensitive keys
        }
        await SettingModel.set(key, String(value));
        updatedKeys.push(key);
      }

      const updatedSettings = await SettingModel.getAllPublic();
      return successResponse(res, updatedSettings, 'บันทึกการตั้งค่าเรียบร้อยแล้ว');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = SettingController;
