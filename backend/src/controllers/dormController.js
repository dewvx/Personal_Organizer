const DormService = require('../services/dormService');
const DormFriendModel = require('../models/dormFriendModel');
const DormBillModel = require('../models/dormBillModel');
const { successResponse, errorResponse } = require('../utils/apiResponse');

const DormController = {
  /**
   * Get Daily Budget summary for Dorm Mode
   */
  async getDailyBudget(req, res, next) {
    try {
      const { date } = req.query;
      const budget = await DormService.getDailyBudget({ date });
      return successResponse(res, budget, 'ดึงข้อมูลงบประมาณรายวันสำเร็จ');
    } catch (err) {
      next(err);
    }
  },

  // ================= Friends (Contacts) =================

  async getFriends(req, res, next) {
    try {
      const { is_archived } = req.query;
      const friends = await DormFriendModel.findAll({ is_archived });
      return successResponse(res, friends, 'ดึงรายชื่อเพื่อนสำเร็จ');
    } catch (err) {
      next(err);
    }
  },

  async getFriendById(req, res, next) {
    try {
      const { id } = req.params;
      const friend = await DormFriendModel.findById(id);
      if (!friend) {
        return errorResponse(res, 'ไม่พบข้อมูลเพื่อน', 404);
      }
      return successResponse(res, friend, 'ดึงข้อมูลเพื่อนสำเร็จ');
    } catch (err) {
      next(err);
    }
  },

  async createFriend(req, res, next) {
    try {
      const { name, nickname, phone, promptpay_number, note } = req.body;
      if (!name || !name.trim()) {
        return errorResponse(res, 'กรุณาระบุชื่อเพื่อน', 400);
      }
      const friend = await DormFriendModel.create({
        name: name.trim(),
        nickname: nickname?.trim() || null,
        phone: phone?.trim() || null,
        promptpay_number: promptpay_number?.trim() || null,
        note: note?.trim() || null,
      });
      return successResponse(res, friend, 'เพิ่มเพื่อนเรียบร้อยแล้ว', 201);
    } catch (err) {
      next(err);
    }
  },

  async updateFriend(req, res, next) {
    try {
      const { id } = req.params;
      const updated = await DormFriendModel.update(id, req.body);
      if (!updated) {
        return errorResponse(res, 'ไม่พบข้อมูลเพื่อนที่ต้องการแก้ไข', 404);
      }
      return successResponse(res, updated, 'แก้ไขข้อมูลเพื่อนสำเร็จ');
    } catch (err) {
      next(err);
    }
  },

  async deleteFriend(req, res, next) {
    try {
      const { id } = req.params;
      const deleted = await DormFriendModel.delete(id);
      if (!deleted) {
        return errorResponse(res, 'ไม่พบข้อมูลเพื่อนที่ต้องการลบ', 404);
      }
      return successResponse(res, { id }, 'ลบเพื่อนเรียบร้อยแล้ว');
    } catch (err) {
      next(err);
    }
  },

  // ================= Bills & Splits =================

  async getBills(req, res, next) {
    try {
      const bills = await DormBillModel.findAll(req.query);
      return successResponse(res, bills, 'ดึงรายการบิลสำเร็จ');
    } catch (err) {
      next(err);
    }
  },

  async getBillById(req, res, next) {
    try {
      const { id } = req.params;
      const bill = await DormBillModel.findById(id);
      if (!bill) {
        return errorResponse(res, 'ไม่พบข้อมูลบิล', 404);
      }
      return successResponse(res, bill, 'ดึงข้อมูลบิลสำเร็จ');
    } catch (err) {
      next(err);
    }
  },

  async createBill(req, res, next) {
    try {
      const { title, total_amount, paid_by_me, payer_friend_id, wallet_id, bill_date, split_type, note, shares, deduct_wallet } = req.body;
      if (!title || !title.trim()) {
        return errorResponse(res, 'กรุณาระบุชื่อรายการบิล', 400);
      }
      const numTotal = parseFloat(total_amount);
      if (isNaN(numTotal) || numTotal <= 0) {
        return errorResponse(res, 'กรุณาระบุจำนวนเงินรวมที่ถูกต้อง', 400);
      }

      const bill = await DormBillModel.create({
        title: title.trim(),
        total_amount: numTotal,
        paid_by_me: paid_by_me !== false,
        payer_friend_id,
        wallet_id,
        bill_date,
        split_type,
        note,
        shares,
        deduct_wallet,
      });

      return successResponse(res, bill, 'สร้างรายการหารเงินเรียบร้อยแล้ว', 201);
    } catch (err) {
      next(err);
    }
  },

  async deleteBill(req, res, next) {
    try {
      const { id } = req.params;
      const deleted = await DormBillModel.delete(id);
      if (!deleted) {
        return errorResponse(res, 'ไม่พบข้อมูลบิลที่ต้องการลบ', 404);
      }
      return successResponse(res, { id }, 'ลบรายการบิลเรียบร้อยแล้ว');
    } catch (err) {
      next(err);
    }
  },

  // ================= Shares & Debt Summary =================

  async settleShare(req, res, next) {
    try {
      const { id } = req.params;
      const { settled_wallet_id, create_transaction } = req.body;
      const result = await DormBillModel.settleShare(id, {
        settled_wallet_id,
        create_transaction,
      });
      return successResponse(res, result, 'เคลียร์ยอดเรียบร้อยแล้ว');
    } catch (err) {
      next(err);
    }
  },

  async unsettleShare(req, res, next) {
    try {
      const { id } = req.params;
      const result = await DormBillModel.unsettleShare(id);
      return successResponse(res, result, 'ยกเลิกการเคลียร์ยอดเรียบร้อยแล้ว');
    } catch (err) {
      next(err);
    }
  },

  async getDebtSummary(req, res, next) {
    try {
      const summary = await DormBillModel.getDebtSummary();
      return successResponse(res, summary, 'ดึงสรุปยอดค้างจ่าย/ค้างรับสำเร็จ');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = DormController;
