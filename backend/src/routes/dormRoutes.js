const express = require('express');
const DormController = require('../controllers/dormController');

const router = express.Router();

// Daily Budget (Phase 1)
router.get('/daily-budget', DormController.getDailyBudget);

// Debt Summary (Phase 2)
router.get('/debt-summary', DormController.getDebtSummary);

// Friends Contacts (Phase 2)
router.get('/friends', DormController.getFriends);
router.post('/friends', DormController.createFriend);
router.get('/friends/:id', DormController.getFriendById);
router.patch('/friends/:id', DormController.updateFriend);
router.delete('/friends/:id', DormController.deleteFriend);

// Bills & Splits (Phase 2)
router.get('/bills', DormController.getBills);
router.post('/bills', DormController.createBill);
router.get('/bills/:id', DormController.getBillById);
router.delete('/bills/:id', DormController.deleteBill);

// Shares Settle Actions (Phase 2)
router.post('/shares/:id/settle', DormController.settleShare);
router.post('/shares/:id/unsettle', DormController.unsettleShare);

module.exports = router;
