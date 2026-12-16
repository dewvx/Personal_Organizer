import React, { useState, useEffect } from 'react';
import { X, UserPlus, Save, Phone, CreditCard, FileText } from 'lucide-react';
import { DormFriend } from '../../types';
import { DormService } from '../../services/dormService';
import { Button } from '../common/Button';
import { useToast } from '../../context/ToastContext';

interface FriendFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  friend?: DormFriend | null;
  onSaved: (friend: DormFriend) => void;
}

export const FriendFormModal: React.FC<FriendFormModalProps> = ({
  isOpen,
  onClose,
  friend,
  onSaved,
}) => {
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [phone, setPhone] = useState('');
  const [promptpay, setPromptpay] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (isOpen) {
      if (friend) {
        setName(friend.name || '');
        setNickname(friend.nickname || '');
        setPhone(friend.phone || '');
        setPromptpay(friend.promptpay_number || '');
        setNote(friend.note || '');
      } else {
        setName('');
        setNickname('');
        setPhone('');
        setPromptpay('');
        setNote('');
      }
    }
  }, [isOpen, friend]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('กรุณาระบุชื่อเพื่อน', 'error');
      return;
    }

    try {
      setSaving(true);
      let res: DormFriend;
      if (friend) {
        res = await DormService.updateFriend(friend.id, {
          name: name.trim(),
          nickname: nickname.trim() || null,
          phone: phone.trim() || null,
          promptpay_number: promptpay.trim() || null,
          note: note.trim() || null,
        });
        showToast('อัปเดตข้อมูลเพื่อนสำเร็จ');
      } else {
        res = await DormService.createFriend({
          name: name.trim(),
          nickname: nickname.trim() || null,
          phone: phone.trim() || null,
          promptpay_number: promptpay.trim() || null,
          note: note.trim() || null,
        });
        showToast('เพิ่มเพื่อนใหม่เรียบร้อยแล้ว');
      }
      onSaved(res);
      onClose();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'เกิดข้อผิดพลาดในการบันทึก', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {friend ? 'แก้ไขข้อมูลเพื่อน' : 'เพิ่มเพื่อนร่วมหารเงิน'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                บันทึกชื่อและเบอร์พร้อมเพย์สำหรับทวง/โอนคืน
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              ชื่อจริง / ชื่อเรียก <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น ต้า พงศธร"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              ชื่อเล่น (ถ้ามี)
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="เช่น ต้า"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <span>เบอร์โทร</span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxx"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1 flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5 text-indigo-500" />
                <span>พร้อมเพย์ / บัญชี</span>
              </label>
              <input
                type="text"
                value={promptpay}
                onChange={(e) => setPromptpay(e.target.value)}
                placeholder="เบอร์ หรือ เลขบัญชี"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span>บันทึกช่วยจำ (เช่น เลขห้อง หรือกลุ่ม)</span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น ห้อง 402, เพื่อนสาขา"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
            <Button variant="ghost" type="button" onClick={onClose} disabled={saving}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={saving} className="flex items-center gap-2">
              <Save className="w-4 h-4" />
              <span>{saving ? 'กำลังบันทึก...' : 'บันทึก'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
