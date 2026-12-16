import React, { useState, useEffect } from 'react';
import {
  X,
  Receipt,
  Users,
  Check,
  Coins,
  Wallet as WalletIcon,
  Plus,
  Save,
  HelpCircle,
} from 'lucide-react';
import { DormFriend, Wallet } from '../../types';
import { DormService } from '../../services/dormService';
import { FinanceService } from '../../services/financeService';
import { Button } from '../common/Button';
import { useToast } from '../../context/ToastContext';

interface SplitBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  friends: DormFriend[];
  onBillCreated: () => void;
  onOpenAddFriend: () => void;
}

export const SplitBillModal: React.FC<SplitBillModalProps> = ({
  isOpen,
  onClose,
  friends,
  onBillCreated,
  onOpenAddFriend,
}) => {
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [paidByMe, setPaidByMe] = useState(true);
  const [payerFriendId, setPayerFriendId] = useState<number | undefined>(undefined);
  const [splitType, setSplitType] = useState<'equal' | 'custom'>('equal');
  const [includeMe, setIncludeMe] = useState(true);
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const [customAmounts, setCustomAmounts] = useState<{ [id: number]: string }>({});
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [selectedWalletId, setSelectedWalletId] = useState<number | undefined>(undefined);
  const [deductWallet, setDeductWallet] = useState(false);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (isOpen) {
      FinanceService.getWallets({ is_archived: false })
        .then((list) => {
          setWallets(list);
          const defaultW = list.find((w) => w.type === 'cash') || list[0];
          if (defaultW) setSelectedWalletId(defaultW.id);
        })
        .catch(() => {});

      // Auto-select all friends initially if 3 or less
      if (friends.length > 0 && friends.length <= 4) {
        setSelectedFriendIds(friends.map((f) => f.id));
      } else {
        setSelectedFriendIds([]);
      }
      setTitle('');
      setTotalAmount('');
      setPaidByMe(true);
      setPayerFriendId(friends[0]?.id);
      setSplitType('equal');
      setIncludeMe(true);
      setCustomAmounts({});
      setDeductWallet(false);
    }
  }, [isOpen, friends]);

  if (!isOpen) return null;

  const numTotal = parseFloat(totalAmount) || 0;
  const participantCount = selectedFriendIds.length + (includeMe ? 1 : 0);
  const equalAmountPerPerson =
    numTotal > 0 && participantCount > 0
      ? Math.round((numTotal / participantCount) * 100) / 100
      : 0;

  const toggleFriend = (id: number) => {
    setSelectedFriendIds((prev) =>
      prev.includes(id) ? prev.filter((fid) => fid !== id) : [...prev, id]
    );
  };

  const handleCustomAmountChange = (friendId: number, val: string) => {
    setCustomAmounts((prev) => ({
      ...prev,
      [friendId]: val,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('กรุณาระบุชื่อรายการบิล', 'error');
      return;
    }
    if (numTotal <= 0) {
      showToast('กรุณาระบุจำนวนเงินรวม', 'error');
      return;
    }
    if (!paidByMe && !payerFriendId) {
      showToast('กรุณาเลือกเพื่อนที่เป็นคนจ่ายเงิน', 'error');
      return;
    }
    if (selectedFriendIds.length === 0) {
      showToast('กรุณาเลือกเพื่อนร่วมหารอย่างน้อย 1 คน', 'error');
      return;
    }

    // Build shares
    const shares: Array<{ friend_id: number; amount: number }> = [];

    if (splitType === 'equal') {
      for (const fId of selectedFriendIds) {
        shares.push({
          friend_id: fId,
          amount: equalAmountPerPerson,
        });
      }
    } else {
      // Custom amounts
      for (const fId of selectedFriendIds) {
        const amt = parseFloat(customAmounts[fId] || '0');
        if (amt > 0) {
          shares.push({
            friend_id: fId,
            amount: amt,
          });
        }
      }
      if (shares.length === 0) {
        showToast('กรุณาระบุยอดเงินสำหรับเพื่อนที่เลือก', 'error');
        return;
      }
    }

    try {
      setSaving(true);
      await DormService.createBill({
        title: title.trim(),
        total_amount: numTotal,
        paid_by_me: paidByMe,
        payer_friend_id: paidByMe ? null : payerFriendId,
        wallet_id: paidByMe && deductWallet ? selectedWalletId : null,
        bill_date: billDate,
        split_type: splitType,
        shares,
        deduct_wallet: paidByMe && deductWallet,
      });

      showToast('บันทึกรายการหารเงินเรียบร้อยแล้ว');
      onBillCreated();
      onClose();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'เกิดข้อผิดพลาดในการบันทึกบิล', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                หารเงิน & ยืมคืนใหม่
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                บันทึกยอดหารค่าอาหาร หรือซื้อของเข้าห้อง
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Title & Total Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                ชื่อรายการ <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น ค่าหมูกระทะ, น้ำดื่ม"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                ยอดเงินรวม (บาท) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Date & Who Paid */}
          <div className="space-y-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                ใครเป็นคนออกเงินมื้อนี้?
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaidByMe(true)}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    paidByMe
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  🙋 ฉันออกเงินก่อน (เพื่อนค้างฉัน)
                </button>

                <button
                  type="button"
                  onClick={() => setPaidByMe(false)}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    !paidByMe
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  🤝 เพื่อนออกให้ก่อน (ฉันค้างเพื่อน)
                </button>
              </div>
            </div>

            {!paidByMe && (
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  เลือกเพื่อนที่ออกเงิน:
                </label>
                {friends.length === 0 ? (
                  <p className="text-xs text-rose-500">ยังไม่มีรายชื่อเพื่อนในระบบ กรุณาเพิ่มเพื่อนก่อน</p>
                ) : (
                  <select
                    value={payerFriendId}
                    onChange={(e) => setPayerFriendId(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                  >
                    {friends.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} {f.nickname ? `(${f.nickname})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {paidByMe && wallets.length > 0 && (
              <div className="pt-2 border-t border-slate-200/50 dark:border-slate-700/50">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={deductWallet}
                    onChange={(e) => setDeductWallet(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>ตัดเงินจากกระเป๋าเงินในระบบทันที (สร้าง Expense Transaction)</span>
                </label>

                {deductWallet && (
                  <div className="mt-2 flex items-center gap-2">
                    <WalletIcon className="w-3.5 h-3.5 text-slate-400" />
                    <select
                      value={selectedWalletId}
                      onChange={(e) => setSelectedWalletId(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 flex-1"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} (คงเหลือ ฿{Number(w.balance).toLocaleString()})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Friends Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-500" />
                <span>เลือกเพื่อนที่ร่วมหาร ({selectedFriendIds.length} คน)</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedFriendIds(
                      selectedFriendIds.length === friends.length ? [] : friends.map((f) => f.id)
                    )
                  }
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {selectedFriendIds.length === friends.length ? 'ยกเลิกทั้งหมด' : 'เลือกทั้งหมด'}
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <button
                  type="button"
                  onClick={onOpenAddFriend}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  <span>เพิ่มเพื่อนใหม่</span>
                </button>
              </div>
            </div>

            {friends.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                <p className="text-xs text-slate-400">ยังไม่มีรายชื่อเพื่อนในระบบ</p>
                <Button size="sm" variant="outline" type="button" onClick={onOpenAddFriend}>
                  + เพิ่มเพื่อนคนแรก
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-36 overflow-y-auto p-1">
                {friends.map((f) => {
                  const isChecked = selectedFriendIds.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => toggleFriend(f.id)}
                      className={`p-2 rounded-xl border text-left text-xs font-medium flex items-center justify-between transition-colors ${
                        isChecked
                          ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200'
                          : 'border-slate-200 dark:border-slate-700/60 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">
                        {f.name} {f.nickname ? `(${f.nickname})` : ''}
                      </span>
                      <div
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border flex-shrink-0 ml-1 ${
                          isChecked
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Split Settings */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                วิธีการหารยอดเงิน:
              </label>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSplitType('equal')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    splitType === 'equal'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  หารเท่ากัน
                </button>
                <button
                  type="button"
                  onClick={() => setSplitType('custom')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    splitType === 'custom'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  กำหนดยอดเอง
                </button>
              </div>
            </div>

            {/* Include Me Option */}
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={includeMe}
                onChange={(e) => setIncludeMe(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>นับฉันรวมในผู้ร่วมหารด้วย (ฉันกินด้วย {includeMe ? '1 ส่วน' : 'ไม่นับ'})</span>
            </label>

            {/* Split Preview */}
            {splitType === 'equal' ? (
              <div className="p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
                  <Coins className="w-4 h-4 text-indigo-500" />
                  <span>
                    หาร {participantCount} คน (ตกคนละ ฿{equalAmountPerPerson.toLocaleString()})
                  </span>
                </div>
                <span className="font-bold text-indigo-700 dark:text-indigo-300">
                  เพื่อนค้างรวม ฿
                  {(equalAmountPerPerson * selectedFriendIds.length).toLocaleString()}
                </span>
              </div>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                <p className="text-[11px] text-slate-400">ระบุยอดเงินที่แต่ละคนต้องจ่าย:</p>
                {selectedFriendIds.map((fId) => {
                  const fr = friends.find((f) => f.id === fId);
                  if (!fr) return null;
                  return (
                    <div key={fId} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                        {fr.name}
                      </span>
                      <div className="flex items-center gap-1 w-28">
                        <span>฿</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={customAmounts[fId] || ''}
                          onChange={(e) => handleCustomAmountChange(fId, e.target.value)}
                          placeholder="0"
                          className="w-full px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Submit */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
            <Button variant="ghost" type="button" onClick={onClose} disabled={saving}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={saving} className="flex items-center gap-2">
              <Save className="w-4 h-4" />
              <span>{saving ? 'กำลังบันทึก...' : 'บันทึกรายการหาร'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
