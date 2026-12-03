// pages/ToolAdmin.tsx — Trang quản lý Tool (/tool), chỉ admin chính.
// Quản lý key / khách / nhật ký cho cả 2 tool: CapCut Pro 9.9.0 và
// GPM Login / AdsPower. Dữ liệu đi qua Vercel Function /api/tool
// (xem utils/toolApi.ts). Phần mở khóa app trên máy khách KHÔNG có
// ở đây — khách vẫn dùng tool .exe trên máy mình như cũ.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ToolKind, ToolLicense, ToolLog, ToolUser, TOOL_PLANS, User } from '../types';
import { toolApi, fmtExpire, fmtDateTime, licenseStatusMeta } from '../utils/toolApi';

interface Props {
  user: User;
}

const TOOLS_META: Record<ToolKind, { name: string; desc: string; icon: string }> = {
  capcut: { name: 'CapCut Pro 9.9.0', desc: 'Key bản quyền CapCut Pro', icon: '🎬' },
  gpm: { name: 'GPM Login / AdsPower', desc: 'Key cho GPM 3.0.2, GPM Global 5.1.7, AdsPower', icon: '🌐' },
};

const GPM_SCOPES = [
  { value: 'all', label: 'Dùng chung tất cả app' },
  { value: 'gpm302', label: 'GPM 3.0.2' },
  { value: 'gpm517', label: 'GPM Global 5.1.7' },
  { value: 'adspower', label: 'AdsPower Global' },
];

const scopeLabel = (s?: string) => (GPM_SCOPES.find((x) => x.value === s)?.label || s || '—');

const inputCls = 'w-full px-4 py-2.5 rounded-2xl border-2 border-pink-50 focus:border-primary focus:outline-none focus:ring-4 focus:ring-pink-100 transition-all font-medium shadow-sm';
const btnPrimary = 'bg-primary hover:bg-pink-600 text-white px-5 py-2.5 rounded-2xl font-bold shadow-lg transition-all disabled:opacity-50';
const btnGhost = 'bg-white border-2 border-pink-100 text-gray-700 px-4 py-2 rounded-2xl font-bold hover:border-primary transition-all';

const ToolAdmin: React.FC<Props> = ({ user }) => {
  const admin = user.username;
  const [tool, setTool] = useState<ToolKind>('capcut');
  const [tab, setTab] = useState<'keys' | 'users' | 'logs'>('keys');
  const [connected, setConnected] = useState<boolean | null>(null);
  const [connectError, setConnectError] = useState('');

  const [licenses, setLicenses] = useState<ToolLicense[]>([]);
  const [users, setUsers] = useState<ToolUser[]>([]);
  const [logs, setLogs] = useState<ToolLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [keySearch, setKeySearch] = useState('');
  const [keyStatus, setKeyStatus] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [logKey, setLogKey] = useState('');

  // Form tạo key mới.
  const [showCreate, setShowCreate] = useState(false);
  const [formHwid, setFormHwid] = useState('AUTO');
  const [formName, setFormName] = useState('');
  const [formContact, setFormContact] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formPlan, setFormPlan] = useState('lifetime');
  const [formDays, setFormDays] = useState(365);
  const [formStartOnActivation, setFormStartOnActivation] = useState(false);
  const [formLabel, setFormLabel] = useState('');
  const [formScope, setFormScope] = useState('all');
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState<{ key: string; expire: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Dialog sửa key / gia hạn.
  const [editKey, setEditKey] = useState<ToolLicense | null>(null);
  const [editName, setEditName] = useState('');
  const [editContact, setEditContact] = useState('');
  const [editHwid, setEditHwid] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [editExpireDate, setEditExpireDate] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Dialog thêm/sửa khách.
  const [editUser, setEditUser] = useState<ToolUser | 'new' | null>(null);
  const [userName, setUserName] = useState('');
  const [userContact, setUserContact] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userNotes, setUserNotes] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // Xóa thì bấm 2 lần (không dùng popup confirm của trình duyệt):
  // lần 1 hiện "Bấm lại để xóa", lần 2 mới xóa thật, 4 giây sau tự hết.
  const [armedDelete, setArmedDelete] = useState('');
  const armTimer = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (armTimer.current) window.clearTimeout(armTimer.current);
    };
  }, []);
  const armDelete = (id: string) => {
    setArmedDelete(id);
    if (armTimer.current) window.clearTimeout(armTimer.current);
    armTimer.current = window.setTimeout(() => setArmedDelete(''), 4000);
  };

  const showNotice = (kind: 'ok' | 'err', text: string) => setNotice({ kind, text });

  const loadLicenses = useCallback(async (t: ToolKind, search: string, status: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const data = await toolApi.listLicenses(admin, t, search, status, 250);
      setLicenses(data.rows);
    } catch (err: any) {
      showNotice('err', err?.message || 'Không tải được danh sách key.');
    } finally {
      setLoading(false);
    }
  }, [admin]);

  const loadUsers = useCallback(async (t: ToolKind, search: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const data = await toolApi.listUsers(admin, t, search, 250);
      setUsers(data.rows);
    } catch (err: any) {
      showNotice('err', err?.message || 'Không tải được danh sách khách.');
    } finally {
      setLoading(false);
    }
  }, [admin]);

  const loadLogs = useCallback(async (t: ToolKind, key: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const data = await toolApi.listLogs(admin, t, key, 200);
      setLogs(data.rows);
    } catch (err: any) {
      showNotice('err', err?.message || 'Không tải được nhật ký.');
    } finally {
      setLoading(false);
    }
  }, [admin]);

  // Đổi tool: kiểm tra kết nối + tải lại tab đang mở.
  useEffect(() => {
    setConnected(null);
    setConnectError('');
    setLicenses([]);
    setUsers([]);
    setLogs([]);
    setNotice(null);
    setCreatedKey(null);
    toolApi.ping(admin, tool)
      .then(() => setConnected(true))
      .catch((err: any) => {
        setConnected(false);
        setConnectError(err?.message || 'Không kết nối được.');
      });
    if (tab === 'keys') loadLicenses(tool, '', 'all');
    if (tab === 'users') loadUsers(tool, '');
    if (tab === 'logs') loadLogs(tool, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool]);

  const switchTab = (next: 'keys' | 'users' | 'logs') => {
    setTab(next);
    setNotice(null);
    if (next === 'keys') loadLicenses(tool, keySearch, keyStatus);
    if (next === 'users') loadUsers(tool, userSearch);
    if (next === 'logs') loadLogs(tool, logKey);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedKey(text);
      window.setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      showNotice('err', 'Không sao chép được, bạn copy tay giúp mình.');
    }
  };

  // --- Tạo key ---
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formContact.trim()) {
      showNotice('err', 'Nhập đủ tên khách và liên hệ (Zalo/SĐT).');
      return;
    }
    setCreating(true);
    setNotice(null);
    try {
      const data = await toolApi.createLicense(admin, tool, {
        hwid: formHwid.trim() || 'AUTO',
        customer_name: formName.trim(),
        customer_contact: formContact.trim(),
        notes: formNotes.trim(),
        plan_key: formPlan,
        custom_days: formPlan === 'custom' ? Number(formDays) || 0 : 0,
        start_on_activation: formStartOnActivation,
        display_label: formLabel.trim(),
        app_scope: tool === 'gpm' ? formScope : undefined,
      });
      setCreatedKey({ key: data.row.license_key, expire: data.expire_date_str });
      showNotice('ok', 'Đã tạo key mới, key đã lưu vào database.');
      loadLicenses(tool, keySearch, keyStatus);
    } catch (err: any) {
      showNotice('err', err?.message || 'Tạo key thất bại.');
    } finally {
      setCreating(false);
    }
  };

  const resetCreateForm = () => {
    setFormHwid('AUTO');
    setFormName('');
    setFormContact('');
    setFormNotes('');
    setFormPlan('lifetime');
    setFormDays(365);
    setFormStartOnActivation(false);
    setFormLabel('');
    setFormScope('all');
    setCreatedKey(null);
  };

  const startCreateForUser = (u: ToolUser) => {
    setFormName(u.full_name || '');
    setFormContact(u.contact || '');
    setFormNotes(u.notes || '');
    setCreatedKey(null);
    setShowCreate(true);
    setTab('keys');
    loadLicenses(tool, keySearch, keyStatus);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // --- Sửa key ---
  const openEditKey = (row: ToolLicense) => {
    setEditKey(row);
    setEditName(row.customer_name || '');
    setEditContact(row.customer_contact || '');
    setEditHwid(row.hwid || 'AUTO');
    setEditStatus(row.status || 'active');
    setEditExpireDate(row.expires_at ? row.expires_at.slice(0, 10) : '');
    setEditLabel(row.display_label || '');
    setEditNotes(row.notes || '');
  };

  const handleSaveEditKey = async () => {
    if (!editKey) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      const updates: Partial<ToolLicense> = {
        customer_name: editName.trim(),
        customer_contact: editContact.trim(),
        hwid: editHwid.trim().toUpperCase() || 'AUTO',
        status: editStatus as ToolLicense['status'],
        display_label: editLabel.trim(),
        notes: editNotes.trim(),
        expires_at: editExpireDate ? new Date(editExpireDate + 'T00:00:00Z').toISOString() : null,
      };
      await toolApi.updateLicense(admin, tool, editKey.license_key, updates);
      setEditKey(null);
      showNotice('ok', 'Đã lưu key.');
      loadLicenses(tool, keySearch, keyStatus);
    } catch (err: any) {
      showNotice('err', err?.message || 'Lưu key thất bại.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleExtend = async (addDays: number, lifetime = false) => {
    if (!editKey) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      const data = await toolApi.extendLicense(admin, tool, editKey.license_key, addDays, lifetime);
      setEditKey(data.row);
      setEditExpireDate(data.row.expires_at ? data.row.expires_at.slice(0, 10) : '');
      setEditLabel(data.row.display_label || '');
      showNotice('ok', lifetime ? 'Đã gia hạn key thành vĩnh viễn.' : `Đã gia hạn key thêm ${addDays} ngày.`);
      loadLicenses(tool, keySearch, keyStatus);
    } catch (err: any) {
      showNotice('err', err?.message || 'Gia hạn thất bại.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSetStatus = async (row: ToolLicense, status: 'active' | 'paused' | 'revoked') => {
    setNotice(null);
    try {
      await toolApi.setLicenseStatus(admin, tool, row.license_key, status);
      showNotice('ok', `Đã đổi trạng thái key thành ${licenseStatusMeta(status).text}.`);
      loadLicenses(tool, keySearch, keyStatus);
    } catch (err: any) {
      showNotice('err', err?.message || 'Đổi trạng thái thất bại.');
    }
  };

  const handleResetHwid = async (row: ToolLicense) => {
    setNotice(null);
    try {
      await toolApi.resetHwid(admin, tool, row.license_key);
      showNotice('ok', 'Đã reset mã máy về AUTO, key dùng được trên máy mới.');
      loadLicenses(tool, keySearch, keyStatus);
    } catch (err: any) {
      showNotice('err', err?.message || 'Reset mã máy thất bại.');
    }
  };

  const handleDeleteLicense = async (row: ToolLicense) => {
    if (armedDelete !== row.license_key) {
      armDelete(row.license_key);
      return;
    }
    setArmedDelete('');
    setNotice(null);
    try {
      await toolApi.deleteLicense(admin, tool, row.license_key);
      showNotice('ok', 'Đã xóa key.');
      loadLicenses(tool, keySearch, keyStatus);
    } catch (err: any) {
      showNotice('err', err?.message || 'Xóa key thất bại.');
    }
  };

  // --- Khách ---
  const openEditUser = (u: ToolUser | 'new') => {
    setEditUser(u);
    if (u === 'new') {
      setUserName('');
      setUserContact('');
      setUserEmail('');
      setUserNotes('');
    } else {
      setUserName(u.full_name || '');
      setUserContact(u.contact || '');
      setUserEmail(u.email || '');
      setUserNotes(u.notes || '');
    }
  };

  const handleSaveUser = async () => {
    if (!userName.trim() || !userContact.trim()) {
      showNotice('err', 'Nhập đủ tên khách và liên hệ.');
      return;
    }
    setSavingUser(true);
    setNotice(null);
    try {
      if (editUser === 'new') {
        await toolApi.createUser(admin, tool, { full_name: userName.trim(), contact: userContact.trim(), email: userEmail.trim(), notes: userNotes.trim() });
        showNotice('ok', 'Đã thêm khách mới.');
      } else if (editUser) {
        await toolApi.updateUser(admin, tool, editUser.id, { full_name: userName.trim(), contact: userContact.trim(), email: userEmail.trim(), notes: userNotes.trim() });
        showNotice('ok', 'Đã lưu thông tin khách.');
      }
      setEditUser(null);
      loadUsers(tool, userSearch);
    } catch (err: any) {
      showNotice('err', err?.message || 'Lưu khách thất bại.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleUserBlock = async (u: ToolUser) => {
    setNotice(null);
    try {
      await toolApi.updateUser(admin, tool, u.id, { status: u.status === 'blocked' ? 'active' : 'blocked' });
      showNotice('ok', u.status === 'blocked' ? 'Đã mở khóa khách.' : 'Đã khóa khách (mọi key của khách này đều bị từ chối).');
      loadUsers(tool, userSearch);
    } catch (err: any) {
      showNotice('err', err?.message || 'Đổi trạng thái khách thất bại.');
    }
  };

  const handleDeleteUser = async (u: ToolUser) => {
    if (armedDelete !== u.id) {
      armDelete(u.id);
      return;
    }
    setArmedDelete('');
    setNotice(null);
    try {
      await toolApi.deleteUser(admin, tool, u.id);
      showNotice('ok', 'Đã xóa khách.');
      loadUsers(tool, userSearch);
    } catch (err: any) {
      showNotice('err', err?.message || 'Xóa khách thất bại.');
    }
  };

  const openLogsForKey = (key: string) => {
    setLogKey(key);
    setTab('logs');
    loadLogs(tool, key);
  };

  const stats = {
    total: licenses.length,
    active: licenses.filter((l) => l.status === 'active').length,
    paused: licenses.filter((l) => l.status === 'paused').length,
    revoked: licenses.filter((l) => l.status === 'revoked').length,
    expired: licenses.filter((l) => l.status === 'expired').length,
  };

  const eventColor = (ev: string) => {
    if (ev === 'activate') return 'bg-green-100 text-green-700';
    if (ev === 'heartbeat') return 'bg-blue-100 text-blue-700';
    if (ev === 'rejected') return 'bg-yellow-100 text-yellow-700';
    if (ev === 'revoked' || ev === 'expired') return 'bg-red-100 text-red-700';
    return 'bg-gray-100 text-gray-600';
  };

  return (
    <div className="space-y-6">
      {/* Tiêu đề + trạng thái kết nối */}
      <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-cute font-bold text-gray-800">🔧 Quản lý Tool</h1>
            <p className="text-gray-400 text-sm mt-1">Cấp key, quản lý khách và xem nhật ký kích hoạt cho CapCut Pro và GPM / AdsPower. Phần mở khóa app vẫn chạy bằng tool trên máy khách như cũ.</p>
          </div>
          <div className="text-sm font-bold">
            {connected === null && <span className="bg-yellow-100 text-yellow-700 px-3 py-1.5 rounded-full">🟡 Đang kiểm tra kết nối…</span>}
            {connected === true && <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-full">🟢 Đã kết nối Supabase</span>}
            {connected === false && <span className="bg-red-100 text-red-700 px-3 py-1.5 rounded-full">🔴 Chưa kết nối</span>}
          </div>
        </div>
        {connected === false && (
          <p className="mt-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
            Không kết nối được tới database của tool: {connectError} Bạn kiểm tra lại Environment Variables TOOL_SUPABASE_URL và TOOL_SUPABASE_SERVICE_KEY trên Vercel rồi deploy lại.
          </p>
        )}
        {/* Chọn tool */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
          {(Object.keys(TOOLS_META) as ToolKind[]).map((k) => (
            <button
              key={k}
              onClick={() => setTool(k)}
              className={`text-left px-5 py-4 rounded-3xl border-2 transition-all ${tool === k ? 'border-primary bg-pink-50 shadow-md' : 'border-pink-100 bg-white hover:border-pink-200'}`}
            >
              <div className="text-lg font-bold text-gray-800">{TOOLS_META[k].icon} {TOOLS_META[k].name}</div>
              <div className="text-sm text-gray-400 mt-0.5">{TOOLS_META[k].desc}</div>
            </button>
          ))}
        </div>
        {/* Thống kê key */}
        <div className="flex flex-wrap gap-2 mt-5 text-sm font-bold">
          <span className="bg-gray-100 text-gray-700 px-3 py-1.5 rounded-full">Tổng: {stats.total}</span>
          <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-full">Đang dùng: {stats.active}</span>
          <span className="bg-yellow-100 text-yellow-700 px-3 py-1.5 rounded-full">Tạm dừng: {stats.paused}</span>
          <span className="bg-red-100 text-red-700 px-3 py-1.5 rounded-full">Thu hồi: {stats.revoked}</span>
          <span className="bg-gray-200 text-gray-600 px-3 py-1.5 rounded-full">Hết hạn: {stats.expired}</span>
        </div>
        {/* Tab */}
        <div className="flex gap-2 mt-5">
          {([['keys', '🔑 Key bản quyền'], ['users', '👥 Khách hàng'], ['logs', '📜 Nhật ký']] as const).map(([v, label]) => (
            <button
              key={v}
              onClick={() => switchTab(v)}
              className={`px-5 py-2.5 rounded-2xl font-bold transition-all ${tab === v ? 'bg-primary text-white shadow-md' : 'bg-white border-2 border-pink-100 text-gray-600 hover:border-primary'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Thông báo (không dùng popup trình duyệt) */}
      {notice && (
        <div className={`rounded-2xl px-4 py-3 text-sm font-bold border ${notice.kind === 'ok' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-red-50 text-red-600 border-red-100'}`}>
          {notice.kind === 'ok' ? '✅ ' : '❌ '}{notice.text}
        </div>
      )}

      {/* ============ TAB KEY ============ */}
      {tab === 'keys' && (
        <div className="space-y-4">
          <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6">
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={keySearch}
                onChange={(e) => setKeySearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') loadLicenses(tool, keySearch, keyStatus); }}
                placeholder="Tìm key, mã máy, tên khách, liên hệ, ghi chú…"
                className={`${inputCls} flex-1 min-w-[220px]`}
              />
              <select value={keyStatus} onChange={(e) => { setKeyStatus(e.target.value); loadLicenses(tool, keySearch, e.target.value); }} className={`${inputCls} w-auto`}>
                <option value="all">Tất cả trạng thái</option>
                <option value="active">Đang dùng</option>
                <option value="paused">Tạm dừng</option>
                <option value="revoked">Đã thu hồi</option>
                <option value="expired">Hết hạn</option>
              </select>
              <button onClick={() => loadLicenses(tool, keySearch, keyStatus)} className={btnPrimary}>Tìm</button>
              <button onClick={() => { setShowCreate(!showCreate); setCreatedKey(null); }} className={btnPrimary}>＋ Tạo key mới</button>
            </div>

            {/* Form tạo key */}
            {showCreate && (
              <form onSubmit={handleCreate} className="mt-6 border-t-2 border-pink-50 pt-6 space-y-4">
                <h3 className="font-cute font-bold text-lg text-gray-800">🔑 Tạo mã bản quyền mới</h3>
                {createdKey && (
                  <div className="bg-green-50 border border-green-100 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3">
                    <span className="font-bold text-green-700">Key mới: <span className="font-mono">{createdKey.key}</span> (Hạn: {createdKey.expire})</span>
                    <button type="button" onClick={() => copyText(createdKey.key)} className="bg-green-600 text-white px-3 py-1.5 rounded-xl text-sm font-bold">
                      {copiedKey === createdKey.key ? 'Đã copy ✓' : '📋 Copy key'}
                    </button>
                    <button type="button" onClick={resetCreateForm} className="text-green-700 underline text-sm font-bold">Tạo key khác</button>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Mã máy khách (HWID)</label>
                    <input value={formHwid} onChange={(e) => setFormHwid(e.target.value)} placeholder="AUTO = máy nào kích hoạt trước thì khóa vào máy đó" className={inputCls} />
                  </div>
                  {tool === 'gpm' && (
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">Phần mềm áp dụng</label>
                      <select value={formScope} onChange={(e) => setFormScope(e.target.value)} className={inputCls}>
                        {GPM_SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Tên khách hàng *</label>
                    <input value={formName} onChange={(e) => setFormName(e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Zalo / SĐT / Liên hệ *</label>
                    <input value={formContact} onChange={(e) => setFormContact(e.target.value)} className={inputCls} />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-gray-700 mb-1">Ghi chú nội bộ</label>
                    <input value={formNotes} onChange={(e) => setFormNotes(e.target.value)} className={inputCls} />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Thời hạn</label>
                  <div className="flex flex-wrap gap-2">
                    {TOOL_PLANS.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setFormPlan(p.key)}
                        className={`px-4 py-2 rounded-2xl font-bold border-2 transition-all ${formPlan === p.key ? 'border-primary bg-pink-50 text-primary' : 'border-pink-100 text-gray-600 hover:border-pink-200'}`}
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                  {formPlan === 'custom' && (
                    <div className="mt-3 flex items-center gap-2">
                      <label className="text-sm font-bold text-gray-700">Số ngày:</label>
                      <input type="number" min={1} value={formDays} onChange={(e) => setFormDays(Number(e.target.value) || 0)} className={`${inputCls} w-32`} />
                    </div>
                  )}
                  <label className="mt-3 flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={formStartOnActivation} onChange={(e) => setFormStartOnActivation(e.target.checked)} className="w-4 h-4 accent-pink-500" />
                    Đếm hạn khi kích hoạt (hạn chỉ bắt đầu tính từ lúc khách kích hoạt lần đầu)
                  </label>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Chữ hiển thị trên phần mềm khi kích hoạt (để trống = tự điền theo gói)</label>
                  <input value={formLabel} onChange={(e) => setFormLabel(e.target.value)} placeholder="VD: Pro vĩnh viễn" className={inputCls} />
                </div>
                <button type="submit" disabled={creating} className={btnPrimary}>{creating ? 'Đang tạo…' : '🔑 Tạo key & lưu vào database'}</button>
              </form>
            )}
          </div>

          {/* Bảng key */}
          <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow overflow-x-auto">
            {loading ? (
              <p className="p-6 text-gray-400 font-bold">Đang tải…</p>
            ) : licenses.length === 0 ? (
              <p className="p-6 text-gray-400 font-bold">Chưa có key nào. Bấm “Tạo key mới” để cấp key đầu tiên.</p>
            ) : (
              <table className="w-full text-sm min-w-[900px]">
                <thead>
                  <tr className="text-left text-gray-400 border-b-2 border-pink-50">
                    <th className="px-4 py-3">Mã bản quyền</th>
                    {tool === 'gpm' && <th className="px-4 py-3">Phạm vi</th>}
                    <th className="px-4 py-3">Khách hàng</th>
                    <th className="px-4 py-3">Mã máy</th>
                    <th className="px-4 py-3">Gói</th>
                    <th className="px-4 py-3">Hết hạn</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Kích hoạt</th>
                    <th className="px-4 py-3">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {licenses.map((row) => {
                    const meta = licenseStatusMeta(row.status);
                    return (
                      <tr key={row.license_key} className="border-b border-pink-50 hover:bg-pink-50/40">
                        <td className="px-4 py-3">
                          <span className="font-mono font-bold text-gray-800">{row.license_key}</span>
                          <button onClick={() => copyText(row.license_key)} className="ml-2 text-xs font-bold text-primary hover:underline">
                            {copiedKey === row.license_key ? 'Đã copy ✓' : 'Copy'}
                          </button>
                          <div className="text-xs text-gray-400 truncate max-w-[220px]">{row.display_label || ''}</div>
                        </td>
                        {tool === 'gpm' && <td className="px-4 py-3 text-gray-600">{scopeLabel(row.app_scope)}</td>}
                        <td className="px-4 py-3">
                          <div className="font-bold text-gray-800">{row.customer_name || '—'}</div>
                          <div className="text-xs text-gray-400">{row.customer_contact || ''}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{row.hwid || 'AUTO'}</td>
                        <td className="px-4 py-3 text-gray-600">{row.plan_key || '—'}</td>
                        <td className="px-4 py-3 text-gray-600">{fmtExpire(row.expires_at)}</td>
                        <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-bold ${meta.cls}`}>{meta.text}</span></td>
                        <td className="px-4 py-3 text-gray-600">{row.activation_count ?? 0} lần</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button onClick={() => openEditKey(row)} className="px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-600 text-xs font-bold hover:bg-blue-100">Sửa / Gia hạn</button>
                            <button onClick={() => handleResetHwid(row)} className="px-2.5 py-1.5 rounded-xl bg-gray-100 text-gray-600 text-xs font-bold hover:bg-gray-200">Reset máy</button>
                            {row.status === 'active' && <button onClick={() => handleSetStatus(row, 'paused')} className="px-2.5 py-1.5 rounded-xl bg-yellow-50 text-yellow-700 text-xs font-bold hover:bg-yellow-100">Tạm dừng</button>}
                            {row.status === 'paused' && <button onClick={() => handleSetStatus(row, 'active')} className="px-2.5 py-1.5 rounded-xl bg-green-50 text-green-700 text-xs font-bold hover:bg-green-100">Mở lại</button>}
                            {row.status !== 'revoked' && <button onClick={() => handleSetStatus(row, 'revoked')} className="px-2.5 py-1.5 rounded-xl bg-orange-50 text-orange-700 text-xs font-bold hover:bg-orange-100">Thu hồi</button>}
                            <button onClick={() => openLogsForKey(row.license_key)} className="px-2.5 py-1.5 rounded-xl bg-purple-50 text-purple-600 text-xs font-bold hover:bg-purple-100">Xem log</button>
                            <button onClick={() => handleDeleteLicense(row)} className={`px-2.5 py-1.5 rounded-xl text-xs font-bold ${armedDelete === row.license_key ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}>
                              {armedDelete === row.license_key ? 'Bấm lại để xóa' : 'Xóa'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ============ TAB KHÁCH ============ */}
      {tab === 'users' && (
        <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') loadUsers(tool, userSearch); }}
              placeholder="Tìm khách theo tên, liên hệ, email, ghi chú…"
              className={`${inputCls} flex-1 min-w-[220px]`}
            />
            <button onClick={() => loadUsers(tool, userSearch)} className={btnPrimary}>Tìm</button>
            <button onClick={() => openEditUser('new')} className={btnPrimary}>＋ Thêm khách hàng</button>
          </div>
          {loading ? (
            <p className="text-gray-400 font-bold">Đang tải…</p>
          ) : users.length === 0 ? (
            <p className="text-gray-400 font-bold">Chưa có khách nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead>
                  <tr className="text-left text-gray-400 border-b-2 border-pink-50">
                    <th className="px-4 py-3">Tên</th>
                    <th className="px-4 py-3">Liên hệ</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Ngày tạo</th>
                    <th className="px-4 py-3">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-b border-pink-50 hover:bg-pink-50/40">
                      <td className="px-4 py-3 font-bold text-gray-800">{u.full_name}</td>
                      <td className="px-4 py-3 text-gray-600">{u.contact}</td>
                      <td className="px-4 py-3 text-gray-600">{u.email || '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-bold ${u.status === 'blocked' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                          {u.status === 'blocked' ? 'Đã khóa' : 'Đang dùng'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{fmtDateTime(u.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button onClick={() => startCreateForUser(u)} className="px-2.5 py-1.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-pink-600">Tạo key</button>
                          <button onClick={() => openEditUser(u)} className="px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-600 text-xs font-bold hover:bg-blue-100">Sửa</button>
                          <button onClick={() => handleToggleUserBlock(u)} className="px-2.5 py-1.5 rounded-xl bg-yellow-50 text-yellow-700 text-xs font-bold hover:bg-yellow-100">
                            {u.status === 'blocked' ? 'Mở khóa' : 'Khóa'}
                          </button>
                          <button onClick={() => handleDeleteUser(u)} className={`px-2.5 py-1.5 rounded-xl text-xs font-bold ${armedDelete === u.id ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}>
                            {armedDelete === u.id ? 'Bấm lại để xóa' : 'Xóa'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============ TAB LOG ============ */}
      {tab === 'logs' && (
        <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={logKey}
              onChange={(e) => setLogKey(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') loadLogs(tool, logKey); }}
              placeholder="Lọc theo mã bản quyền (để trống = xem tất cả)…"
              className={`${inputCls} flex-1 min-w-[220px]`}
            />
            <button onClick={() => loadLogs(tool, logKey)} className={btnPrimary}>Tải nhật ký</button>
            {logKey && <button onClick={() => { setLogKey(''); loadLogs(tool, ''); }} className={btnGhost}>Xem tất cả</button>}
          </div>
          {loading ? (
            <p className="text-gray-400 font-bold">Đang tải…</p>
          ) : logs.length === 0 ? (
            <p className="text-gray-400 font-bold">Chưa có nhật ký nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead>
                  <tr className="text-left text-gray-400 border-b-2 border-pink-50">
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3">Sự kiện</th>
                    <th className="px-4 py-3">Mã bản quyền</th>
                    <th className="px-4 py-3">Mã máy</th>
                    <th className="px-4 py-3">Tên máy / User</th>
                    <th className="px-4 py-3">Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className="border-b border-pink-50 hover:bg-pink-50/40">
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDateTime(l.created_at)}</td>
                      <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-bold ${eventColor(l.event_type)}`}>{l.event_type}</span></td>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-gray-800">{l.license_key}</td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-600">{l.hwid || '—'}</td>
                      <td className="px-4 py-3 text-gray-600">{l.pc_name || '—'}{l.os_user ? ` / ${l.os_user}` : ''}</td>
                      <td className="px-4 py-3 text-gray-600">{l.detail || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============ DIALOG SỬA KEY ============ */}
      {editKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setEditKey(null)}>
          <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-cute font-bold text-xl text-gray-800 mb-1">Sửa key {editKey.license_key}</h3>
            <p className="text-sm text-gray-400 mb-4">Gói hiện tại: {editKey.plan_key || '—'} • Đã kích hoạt {editKey.activation_count ?? 0} lần</p>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Tên khách hàng</label>
                <input value={editName} onChange={(e) => setEditName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Zalo / SĐT / Liên hệ</label>
                <input value={editContact} onChange={(e) => setEditContact(e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Mã máy (HWID)</label>
                  <input value={editHwid} onChange={(e) => setEditHwid(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Trạng thái</label>
                  <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className={inputCls}>
                    <option value="active">Đang dùng</option>
                    <option value="paused">Tạm dừng</option>
                    <option value="revoked">Đã thu hồi</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Ngày hết hạn (để trống = vĩnh viễn)</label>
                <input type="date" value={editExpireDate} onChange={(e) => setEditExpireDate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Gia hạn nhanh</label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => handleExtend(30)} className={btnGhost}>+30 ngày</button>
                  <button type="button" onClick={() => handleExtend(90)} className={btnGhost}>+90 ngày</button>
                  <button type="button" onClick={() => handleExtend(365)} className={btnGhost}>+1 năm</button>
                  <button type="button" onClick={() => handleExtend(1095)} className={btnGhost}>+3 năm</button>
                  <button type="button" onClick={() => handleExtend(0, true)} className={btnGhost}>Vĩnh viễn</button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Chữ hiển thị trên phần mềm</label>
                <input value={editLabel} onChange={(e) => setEditLabel(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Ghi chú nội bộ</label>
                <input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className={inputCls} />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={handleSaveEditKey} disabled={savingEdit} className={`${btnPrimary} flex-1`}>{savingEdit ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
              <button onClick={() => setEditKey(null)} className={btnGhost}>Đóng</button>
            </div>
          </div>
        </div>
      )}

      {/* ============ DIALOG THÊM/SỬA KHÁCH ============ */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setEditUser(null)}>
          <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-cute font-bold text-xl text-gray-800 mb-4">{editUser === 'new' ? 'Thêm khách hàng mới' : 'Sửa khách hàng'}</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Tên khách hàng *</label>
                <input value={userName} onChange={(e) => setUserName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Zalo / SĐT / Liên hệ *</label>
                <input value={userContact} onChange={(e) => setUserContact(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Email</label>
                <input value={userEmail} onChange={(e) => setUserEmail(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Ghi chú</label>
                <input value={userNotes} onChange={(e) => setUserNotes(e.target.value)} className={inputCls} />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={handleSaveUser} disabled={savingUser} className={`${btnPrimary} flex-1`}>{savingUser ? 'Đang lưu…' : 'Lưu'}</button>
              <button onClick={() => setEditUser(null)} className={btnGhost}>Đóng</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ToolAdmin;
