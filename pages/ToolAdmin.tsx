// pages/ToolAdmin.tsx — Trang quản lý Tool (/tool), chỉ admin chính.
//
// Cấu trúc 2 tầng, đúng như tool PC nhưng gom nhiều tool vào 1 web:
// - Tầng 1 (lưới tool): 1 thẻ cho mỗi tool (CapCut Pro, GPM/AdsPower,
//   và các tool bạn thêm sau). Nhấn vào thẻ nào thì mở trang quản lý
//   của tool đó. Có nút "＋ Thêm tool mới".
// - Tầng 2 (trang quản lý 1 tool): tab y hệt tool PC — tool có nhiều
//   app con (như GPM: 5.1.7 / 3.0.2 / AdsPower) thì mỗi app 1 tab,
//   rồi tới tab Khách hàng, Nhật ký, Cấu hình.
// - Tab Cấu hình: nhập URL + key Supabase của tool đó ngay trên web
//   (như tab Cấu Hình Supabase ở tool PC). Cấu hình lưu vào database
//   nên máy nào đăng nhập admin chính cũng dùng được, khỏi nhập lại.
// - Phần mở khóa app trên máy khách KHÔNG có ở đây — khách vẫn dùng
//   tool .exe trên máy mình như cũ.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToolLicense, ToolLog, ToolPoolAccount, ToolUser, TOOL_PLANS, User } from '../types';
import {
  ToolConfig,
  loadToolConfigs,
  saveToolConfigs,
  loadToolConfigsUpdatedAt,
  loadToolConfigsFromCloud,
  saveToolConfigsToCloud,
  isToolConfigured,
  appScopeTabs,
  scopeLabel,
  parseScopesText,
  scopesToText,
  slugifyId,
} from '../utils/toolConfig';
import { createToolApi, computePlanExpiry, fmtExpire, fmtDateTime, licenseStatusMeta } from '../utils/toolApi';

interface Props {
  user: User;
}

const inputCls = 'w-full px-4 py-2.5 rounded-2xl border-2 border-pink-50 focus:border-primary focus:outline-none focus:ring-4 focus:ring-pink-100 transition-all font-medium shadow-sm';
const btnPrimary = 'bg-primary hover:bg-pink-600 text-white px-5 py-2.5 rounded-2xl font-bold shadow-lg transition-all disabled:opacity-50';
const btnGhost = 'bg-white border-2 border-pink-100 text-gray-700 px-4 py-2 rounded-2xl font-bold hover:border-primary transition-all';

const ToolAdmin: React.FC<Props> = ({ user }) => {
  const [configs, setConfigs] = useState<ToolConfig[]>(() => loadToolConfigs());
  const [activeId, setActiveId] = useState<string | null>(null);
  // Bộ gọi API cho admin đang đăng nhập (username gửi kèm header để
  // function /api/tool kiểm tra quyền).
  const api = useMemo(() => createToolApi(user.username), [user.username]);
  const active = configs.find((c) => c.id === activeId) || null;
  const scoped = !!active && !!active.scopes && active.scopes.length > 0;
  const appTabs = active ? appScopeTabs(active) : [];

  // Tab đang mở trong trang quản lý 1 tool: 'keys' (tool 1 app),
  // mã app con (tool nhiều app), 'users', 'logs', 'config'.
  const [tab, setTab] = useState('keys');
  const [connected, setConnected] = useState<boolean | null>(null);
  const [connectError, setConnectError] = useState('');

  const [licenses, setLicenses] = useState<ToolLicense[]>([]);
  const [users, setUsers] = useState<ToolUser[]>([]);
  const [logs, setLogs] = useState<ToolLog[]>([]);
  const [poolAccounts, setPoolAccounts] = useState<ToolPoolAccount[]>([]);
  const [poolBulkText, setPoolBulkText] = useState('');
  const [addingPool, setAddingPool] = useState(false);
  const [poolTableMissing, setPoolTableMissing] = useState(false);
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
  const [formLabel, setFormLabel] = useState('Pro vĩnh viễn');
  const [formScopeAll, setFormScopeAll] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState<{ key: string; expire: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Dialog sửa key / gia hạn.
  const [editKey, setEditKey] = useState<ToolLicense | null>(null);
  const [editName, setEditName] = useState('');
  const [editContact, setEditContact] = useState('');
  const [editHwid, setEditHwid] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [editScope, setEditScope] = useState('all');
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

  // Form thêm tool mới (ở lưới tool).
  const [showAddTool, setShowAddTool] = useState(false);
  const [addToolError, setAddToolError] = useState('');
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('🔧');
  const [newDesc, setNewDesc] = useState('');
  const [newSchema, setNewSchema] = useState('');
  const [newPrefix, setNewPrefix] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newAnon, setNewAnon] = useState('');
  const [newService, setNewService] = useState('');
  const [newScopes, setNewScopes] = useState('');
  const [savingTool, setSavingTool] = useState(false);

  // Form tab Cấu hình của tool đang mở.
  const [cfgName, setCfgName] = useState('');
  const [cfgIcon, setCfgIcon] = useState('');
  const [cfgDesc, setCfgDesc] = useState('');
  const [cfgUrl, setCfgUrl] = useState('');
  const [cfgAnon, setCfgAnon] = useState('');
  const [cfgService, setCfgService] = useState('');
  const [cfgSchema, setCfgSchema] = useState('');
  const [cfgPrefix, setCfgPrefix] = useState('');
  const [cfgScopes, setCfgScopes] = useState('');
  const [showKeys, setShowKeys] = useState(false);
  const [testingCfg, setTestingCfg] = useState(false);

  // Xóa thì bấm 2 lần (không dùng popup confirm của trình duyệt):
  // lần 1 hiện "Bấm lại để xóa", lần 2 mới xóa thật, 4 giây sau tự hết.
  const [armedDelete, setArmedDelete] = useState('');
  const armTimer = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (armTimer.current) window.clearTimeout(armTimer.current);
    };
  }, [api]);
  const armDelete = (id: string) => {
    setArmedDelete(id);
    if (armTimer.current) window.clearTimeout(armTimer.current);
    armTimer.current = window.setTimeout(() => setArmedDelete(''), 4000);
  };

  const showNotice = (kind: 'ok' | 'err', text: string) => setNotice({ kind, text });

  // Đồng bộ cấu hình tool qua database (Firestore app_settings):
  // máy nào đăng nhập admin chính cũng tải được cấu hình đã lưu.
  // Bên nào mới hơn thì thắng (so bằng updatedAt) để 2 máy không
  // ghi đè lẫn nhau; máy chưa từng đồng bộ mà đã có cấu hình thì
  // đẩy lên 1 lần để các máy khác tải về được.
  const cloudSynced = useRef(false);
  useEffect(() => {
    if (cloudSynced.current) return;
    cloudSynced.current = true;
    (async () => {
      const cloud = await loadToolConfigsFromCloud();
      const local = loadToolConfigs();
      const localTs = loadToolConfigsUpdatedAt();
      if (cloud) {
        if (cloud.updatedAt > localTs) {
          saveToolConfigs(cloud.list, cloud.updatedAt);
          setConfigs(loadToolConfigs());
        } else if (localTs > cloud.updatedAt) {
          await saveToolConfigsToCloud(local, localTs);
        }
      } else if (local.some((c) => c.supabaseUrl.trim())) {
        const ts = Date.now();
        saveToolConfigs(local, ts);
        await saveToolConfigsToCloud(local, ts);
      }
    })();
  }, []);

  // Tab mặc định khi mở 1 tool: tab app đầu tiên (tool nhiều app)
  // hoặc tab Key (tool 1 app).
  const defaultTabFor = (cfg: ToolConfig): string => {
    const tabs = appScopeTabs(cfg);
    return tabs.length > 0 ? tabs[0].value : 'keys';
  };

  const openTool = (cfg: ToolConfig) => {
    setActiveId(cfg.id);
    setTab(defaultTabFor(cfg));
    setNotice(null);
    setCreatedKey(null);
    setShowCreate(false);
    setKeySearch('');
    setKeyStatus('all');
    setUserSearch('');
    setLogKey('');
    window.scrollTo({ top: 0 });
  };

  const backToGrid = () => {
    setActiveId(null);
    setNotice(null);
  };

  const loadLicenses = useCallback(async (cfg: ToolConfig, search: string, status: string, scope: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const data = await api.listLicenses(cfg, search, status, 250, scope);
      setLicenses(data.rows);
    } catch (err: any) {
      showNotice('err', err?.message || 'Không tải được danh sách key.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadUsers = useCallback(async (cfg: ToolConfig, search: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const data = await api.listUsers(cfg, search, 250);
      setUsers(data.rows);
    } catch (err: any) {
      showNotice('err', err?.message || 'Không tải được danh sách khách.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadLogs = useCallback(async (cfg: ToolConfig, key: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const data = await api.listLogs(cfg, key, 200);
      setLogs(data.rows);
    } catch (err: any) {
      showNotice('err', err?.message || 'Không tải được nhật ký.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadPoolAccounts = useCallback(async (cfg: ToolConfig) => {
    setLoading(true);
    setNotice(null);
    setPoolTableMissing(false);
    try {
      const data = await api.listPoolAccounts(cfg);
      setPoolAccounts(data.rows);
    } catch (err: any) {
      const msg = String(err?.message || 'Không tải được danh sách Pool CapCut.');
      if (msg.includes('404') || msg.toLowerCase().includes('capcut_pool_accounts') || msg.toLowerCase().includes('relation')) {
        setPoolTableMissing(true);
      }
      showNotice('err', msg);
    } finally {
      setLoading(false);
    }
  }, [api]);

  const hasCapCutPool = !!active && active.schema.trim().toLowerCase() === 'capcut';
  const isKeysTab = (t: string) => t === 'keys' || appTabs.some((s) => s.value === t);

  // Đổi tool/tab: kiểm tra kết nối + tải lại dữ liệu của tab đó.
  useEffect(() => {
    if (!active) return;
    setConnected(null);
    setConnectError('');
    setLicenses([]);
    setUsers([]);
    setLogs([]);
    setPoolAccounts([]);
    setNotice(null);
    api.ping(active)
      .then(() => setConnected(true))
      .catch((err: any) => {
        setConnected(false);
        setConnectError(err?.message || 'Không kết nối được.');
      });
    if (isKeysTab(tab)) loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab);
    if (tab === 'users') loadUsers(active, userSearch);
    if (tab === 'logs') loadLogs(active, logKey);
    if (tab === 'pool') loadPoolAccounts(active);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, tab]);

  const switchTab = (next: string) => {
    if (!active) return;
    setTab(next);
    setNotice(null);
    if (next === 'users') loadUsers(active, userSearch);
    else if (next === 'logs') loadLogs(active, logKey);
    else if (next === 'pool') loadPoolAccounts(active);
    else if (next === 'config') loadConfigForm(active);
    else loadLicenses(active, keySearch, keyStatus, next === 'keys' ? '' : next);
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

  // Nhãn hiển thị tự điền theo gói đã chọn: Vĩnh viễn → "Pro vĩnh
  // viễn", gói có hạn → "Gia hạn vào DD/MM/YYYY" (ngày = hôm nay +
  // số ngày của gói), đếm hạn khi kích hoạt → "Gia hạn vào {{DATE}}"
  // (ngày chỉ có khi khách kích hoạt). Gõ tay vào ô nhãn vẫn được,
  // đổi gói thì nó điền lại theo gói mới.
  const autoLabelFor = (plan: string, days: number, startOnAct: boolean) =>
    computePlanExpiry(plan, plan === 'custom' ? days : 0, startOnAct).display_label;

  const selectPlan = (key: string) => {
    setFormPlan(key);
    setFormLabel(autoLabelFor(key, Number(formDays) || 0, formStartOnActivation));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    if (!formName.trim()) {
      showNotice('err', 'Nhập tên khách hàng.');
      return;
    }
    setCreating(true);
    setNotice(null);
    try {
      const data = await api.createLicense(active, {
        hwid: formHwid.trim() || 'AUTO',
        customer_name: formName.trim(),
        customer_contact: formContact.trim(),
        notes: formNotes.trim(),
        plan_key: formPlan,
        custom_days: formPlan === 'custom' ? Number(formDays) || 0 : 0,
        start_on_activation: formStartOnActivation,
        display_label: formLabel.trim(),
        app_scope: scoped ? (formScopeAll ? 'all' : tab === 'keys' ? 'all' : tab) : undefined,
      });
      setCreatedKey({ key: data.row.license_key, expire: data.expire_date_str });
      showNotice('ok', 'Đã tạo key mới, key đã lưu vào database.');
      loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab);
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
    setFormLabel('Pro vĩnh viễn');
    setFormScopeAll(false);
    setCreatedKey(null);
  };

  const startCreateForUser = (u: ToolUser) => {
    if (!active) return;
    setFormName(u.full_name || '');
    setFormContact(u.contact || '');
    setFormNotes(u.notes || '');
    setCreatedKey(null);
    setShowCreate(true);
    setTab(defaultTabFor(active));
    loadLicenses(active, keySearch, keyStatus, defaultTabFor(active) === 'keys' ? '' : defaultTabFor(active));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // --- Sửa key ---
  const openEditKey = (row: ToolLicense) => {
    setEditKey(row);
    setEditName(row.customer_name || '');
    setEditContact(row.customer_contact || '');
    setEditHwid(row.hwid || 'AUTO');
    setEditStatus(row.status || 'active');
    setEditScope(row.app_scope || 'all');
    setEditExpireDate(row.expires_at ? row.expires_at.slice(0, 10) : '');
    setEditLabel(row.display_label || '');
    setEditNotes(row.notes || '');
  };

  const handleSaveEditKey = async () => {
    if (!editKey || !active) return;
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
      if (scoped) updates.app_scope = editScope;
      await api.updateLicense(active, editKey.license_key, updates);
      setEditKey(null);
      showNotice('ok', 'Đã lưu key.');
      loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab);
    } catch (err: any) {
      showNotice('err', err?.message || 'Lưu key thất bại.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleExtend = async (addDays: number, lifetime = false) => {
    if (!editKey || !active) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      const data = await api.extendLicense(active, editKey.license_key, addDays, lifetime);
      setEditKey(data.row);
      setEditExpireDate(data.row.expires_at ? data.row.expires_at.slice(0, 10) : '');
      setEditLabel(data.row.display_label || '');
      showNotice('ok', lifetime ? 'Đã gia hạn key thành vĩnh viễn.' : `Đã gia hạn key thêm ${addDays} ngày.`);
      loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab);
    } catch (err: any) {
      showNotice('err', err?.message || 'Gia hạn thất bại.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSetStatus = async (row: ToolLicense, status: 'active' | 'paused' | 'revoked') => {
    if (!active) return;
    setNotice(null);
    try {
      await api.setLicenseStatus(active, row.license_key, status);
      showNotice('ok', `Đã đổi trạng thái key thành ${licenseStatusMeta(status).text}.`);
      loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab);
    } catch (err: any) {
      showNotice('err', err?.message || 'Đổi trạng thái thất bại.');
    }
  };

  const handleResetHwid = async (row: ToolLicense) => {
    if (!active) return;
    setNotice(null);
    try {
      await api.resetHwid(active, row.license_key);
      showNotice('ok', 'Đã reset mã máy về AUTO, key dùng được trên máy mới.');
      loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab);
    } catch (err: any) {
      showNotice('err', err?.message || 'Reset mã máy thất bại.');
    }
  };

  const handleDeleteLicense = async (row: ToolLicense) => {
    if (!active) return;
    if (armedDelete !== row.license_key) {
      armDelete(row.license_key);
      return;
    }
    setArmedDelete('');
    setNotice(null);
    try {
      await api.deleteLicense(active, row.license_key);
      showNotice('ok', 'Đã xóa key.');
      loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab);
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
    if (!active) return;
    if (!userName.trim()) {
      showNotice('err', 'Nhập tên khách hàng.');
      return;
    }
    setSavingUser(true);
    setNotice(null);
    try {
      if (editUser === 'new') {
        await api.createUser(active, { full_name: userName.trim(), contact: userContact.trim(), email: userEmail.trim(), notes: userNotes.trim() });
        showNotice('ok', 'Đã thêm khách mới.');
      } else if (editUser) {
        await api.updateUser(active, editUser.id, { full_name: userName.trim(), contact: userContact.trim(), email: userEmail.trim(), notes: userNotes.trim() });
        showNotice('ok', 'Đã lưu thông tin khách.');
      }
      setEditUser(null);
      loadUsers(active, userSearch);
    } catch (err: any) {
      showNotice('err', err?.message || 'Lưu khách thất bại.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleUserBlock = async (u: ToolUser) => {
    if (!active) return;
    setNotice(null);
    try {
      await api.updateUser(active, u.id, { status: u.status === 'blocked' ? 'active' : 'blocked' });
      showNotice('ok', u.status === 'blocked' ? 'Đã mở khóa khách.' : 'Đã khóa khách (mọi key của khách này đều bị từ chối).');
      loadUsers(active, userSearch);
    } catch (err: any) {
      showNotice('err', err?.message || 'Đổi trạng thái khách thất bại.');
    }
  };

  const handleDeleteUser = async (u: ToolUser) => {
    if (!active) return;
    if (armedDelete !== u.id) {
      armDelete(u.id);
      return;
    }
    setArmedDelete('');
    setNotice(null);
    try {
      await api.deleteUser(active, u.id);
      showNotice('ok', 'Đã xóa khách.');
      loadUsers(active, userSearch);
    } catch (err: any) {
      showNotice('err', err?.message || 'Xóa khách thất bại.');
    }
  };

  const openLogsForKey = (key: string) => {
    if (!active) return;
    setLogKey(key);
    setTab('logs');
    loadLogs(active, key);
  };

  // --- Pool tài khoản CapCut Pro ---
  const handleAddPoolBulk = async () => {
    if (!active) return;
    if (!poolBulkText.trim()) {
      showNotice('err', 'Vui lòng dán ít nhất 1 dòng tài khoản CapCut Pro.');
      return;
    }
    setAddingPool(true);
    setNotice(null);
    try {
      const res = await api.addPoolAccountsBulk(active, poolBulkText);
      setPoolBulkText('');
      showNotice('ok', `Đã nạp ${res.added}/${res.totalParsed} tài khoản Pro mới vào Pool (acc trùng tự bỏ qua).`);
      loadPoolAccounts(active);
    } catch (err: any) {
      showNotice('err', err?.message || 'Nạp tài khoản Pool thất bại.');
    } finally {
      setAddingPool(false);
    }
  };

  const handleTogglePool = async (acc: ToolPoolAccount) => {
    if (!active) return;
    setNotice(null);
    try {
      await api.togglePoolAccount(active, acc.id, !acc.enabled);
      showNotice('ok', acc.enabled ? `Đã tắt acc ${acc.label}.` : `Đã bật lại acc ${acc.label}.`);
      loadPoolAccounts(active);
    } catch (err: any) {
      showNotice('err', err?.message || 'Đổi trạng thái acc thất bại.');
    }
  };

  const handleResetPoolCooldowns = async () => {
    if (!active) return;
    setNotice(null);
    try {
      await api.resetPoolCooldowns(active);
      showNotice('ok', 'Đã xóa toàn bộ Cooldown cho tất cả acc trong Pool.');
      loadPoolAccounts(active);
    } catch (err: any) {
      showNotice('err', err?.message || 'Xóa Cooldown thất bại.');
    }
  };

  const handleDeletePool = async (acc: ToolPoolAccount) => {
    if (!active) return;
    const armKey = `pool:${acc.id}`;
    if (armedDelete !== armKey) {
      armDelete(armKey);
      return;
    }
    setArmedDelete('');
    setNotice(null);
    try {
      await api.deletePoolAccount(active, acc.id);
      showNotice('ok', `Đã xóa acc ${acc.label} khỏi Pool.`);
      loadPoolAccounts(active);
    } catch (err: any) {
      showNotice('err', err?.message || 'Xóa acc Pool thất bại.');
    }
  };

  // --- Cấu hình tool ---
  const loadConfigForm = (cfg: ToolConfig) => {
    setCfgName(cfg.name);
    setCfgIcon(cfg.icon);
    setCfgDesc(cfg.desc);
    setCfgUrl(cfg.supabaseUrl);
    setCfgAnon(cfg.anonKey);
    setCfgService(cfg.serviceKey);
    setCfgSchema(cfg.schema);
    setCfgPrefix(cfg.keyPrefix);
    setCfgScopes(scopesToText(cfg.scopes));
  };

  const draftConfigFromForm = (base: ToolConfig): ToolConfig => ({
    ...base,
    name: cfgName.trim() || base.name,
    icon: cfgIcon.trim() || '🔧',
    desc: cfgDesc.trim(),
    supabaseUrl: cfgUrl.trim().replace(/\/$/, ''),
    anonKey: cfgAnon.trim(),
    serviceKey: cfgService.trim(),
    schema: cfgSchema.trim() || base.schema,
    keyPrefix: cfgPrefix.trim().toUpperCase() || base.keyPrefix,
    scopes: parseScopesText(cfgScopes, cfgPrefix.trim().toUpperCase() || base.keyPrefix),
  });

  const handleSaveConfig = async () => {
    if (!active) return;
    if (!cfgUrl.trim() || !cfgService.trim()) {
      showNotice('err', 'Nhập đủ Supabase URL và Service Role Key rồi mới lưu.');
      return;
    }
    const se = schemaFieldError(cfgSchema);
    if (se) {
      showNotice('err', se);
      return;
    }
    const next = draftConfigFromForm(active);
    const list = configs.map((c) => (c.id === active.id ? next : c));
    setConfigs(list);
    const ts = saveToolConfigs(list);
    saveToolConfigsToCloud(list, ts);
    setConnected(null);
    showNotice('ok', 'Đã lưu cấu hình. Đang kiểm tra kết nối…');
    try {
      await api.ping(next);
      setConnected(true);
      showNotice('ok', 'Đã lưu cấu hình, kết nối Supabase thành công.');
    } catch (err: any) {
      setConnected(false);
      setConnectError(err?.message || 'Không kết nối được.');
      showNotice('err', err?.message || 'Lưu rồi nhưng không kết nối được, bạn kiểm tra lại URL/key.');
    }
  };

  const handleTestConfig = async () => {
    if (!active) return;
    if (!cfgUrl.trim() || !cfgService.trim()) {
      showNotice('err', 'Nhập đủ Supabase URL và Service Role Key rồi mới test.');
      return;
    }
    setTestingCfg(true);
    setNotice(null);
    try {
      await api.ping(draftConfigFromForm(active));
      showNotice('ok', 'Kết nối Supabase thành công.');
    } catch (err: any) {
      showNotice('err', err?.message || 'Kết nối thất bại.');
    } finally {
      setTestingCfg(false);
    }
  };

  const handleDeleteTool = () => {
    if (!active) return;
    if (armedDelete !== active.id) {
      armDelete(active.id);
      return;
    }
    setArmedDelete('');
    const list = configs.filter((c) => c.id !== active.id);
    setConfigs(list);
    const ts = saveToolConfigs(list);
    saveToolConfigsToCloud(list, ts);
    backToGrid();
  };

  // --- Thêm tool mới ---
  // Kiểm tra ô Schema: chỉ nhận tên schema (vd michanger), chặn
  // nhập tên 3 bảng (vd michanger_users, ...) vì web tự thêm
  // _users / _licenses / _logs vào sau tên schema.
  const schemaFieldError = (schema: string): string => {
    const s = schema.trim();
    if (!s) return 'Nhập Schema Supabase.';
    if (/[\s,.;]/.test(s) || s.includes('_users') || s.includes('_licenses') || s.includes('_logs')) {
      return 'Ô Schema chỉ nhập tên schema thôi, vd michanger — không nhập tên 3 bảng (web tự thêm _users / _licenses / _logs).';
    }
    return '';
  };

  const handleAddTool = async () => {
    if (!newName.trim() || !newSchema.trim() || !newPrefix.trim()) {
      // Báo lỗi NGAY TRONG FORM (báo ở đầu trang thì user cuộn
      // xuống form sẽ không thấy, tưởng bấm Lưu không có gì xảy ra).
      setAddToolError('Bạn nhập đủ Tên tool, Schema Supabase và Tiền tố key rồi bấm Lưu lại nhé (3 ô có dấu *).');
      return;
    }
    const se = schemaFieldError(newSchema);
    if (se) {
      setAddToolError(se);
      return;
    }
    setAddToolError('');
    let id = slugifyId(newName);
    if (configs.some((c) => c.id === id)) id = `${id}-${Date.now()}`;
    const scopes = parseScopesText(newScopes, newPrefix.trim().toUpperCase());
    const cfg: ToolConfig = {
      id,
      name: newName.trim(),
      desc: newDesc.trim(),
      icon: newIcon.trim() || '🔧',
      supabaseUrl: newUrl.trim().replace(/\/$/, ''),
      anonKey: newAnon.trim(),
      serviceKey: newService.trim(),
      schema: newSchema.trim(),
      keyPrefix: newPrefix.trim().toUpperCase(),
      scopes: scopes.length > 0 ? scopes : undefined,
    };
    const list = [...configs, cfg];
    setConfigs(list);
    const ts = saveToolConfigs(list);
    saveToolConfigsToCloud(list, ts);
    setShowAddTool(false);
    setNewName('');
    setNewIcon('🔧');
    setNewDesc('');
    setNewSchema('');
    setNewPrefix('');
    setNewUrl('');
    setNewAnon('');
    setNewService('');
    setNewScopes('');
    setNotice(null);
    openTool(cfg);
    setTab('config');
    loadConfigForm(cfg);
    showNotice('ok', 'Đã thêm tool mới. Bạn nhập nốt URL + key Supabase ở tab Cấu hình rồi bấm Lưu.');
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

  // ================= LƯỚI TOOL =================
  if (!active) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6">
          <h1 className="text-2xl font-cute font-bold text-gray-800">🔧 Quản lý Tool</h1>
          <p className="text-gray-400 text-sm mt-1">Nhấn vào tool nào thì mở trang quản lý của tool đó (cấp key, quản lý khách, xem nhật ký). Phần mở khóa app vẫn chạy bằng tool trên máy khách như cũ.</p>
        </div>

        {notice && (
          <div className={`rounded-2xl px-4 py-3 text-sm font-bold border ${notice.kind === 'ok' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-red-50 text-red-600 border-red-100'}`}>
            {notice.kind === 'ok' ? '✅ ' : '❌ '}{notice.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {configs.map((cfg) => {
            const ok = isToolConfigured(cfg);
            return (
              <button
                key={cfg.id}
                onClick={() => openTool(cfg)}
                className="text-left bg-white rounded-[28px] border-2 border-pink-100 shadow p-6 hover:border-primary hover:shadow-lg transition-all"
              >
                <div className="text-4xl mb-3">{cfg.icon}</div>
                <div className="text-lg font-bold text-gray-800">{cfg.name}</div>
                <div className="text-sm text-gray-400 mt-1">{cfg.desc}</div>
                <div className="mt-4">
                  {ok
                    ? <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-full text-xs font-bold">🟢 Đã cấu hình — bấm để quản lý</span>
                    : <span className="bg-yellow-100 text-yellow-700 px-3 py-1.5 rounded-full text-xs font-bold">🟡 Chưa nhập Supabase — bấm để cấu hình</span>}
                </div>
              </button>
            );
          })}

          {/* Thẻ thêm tool mới */}
          <button
            onClick={() => { setShowAddTool(!showAddTool); setAddToolError(''); }}
            className="text-left bg-white rounded-[28px] border-2 border-dashed border-pink-200 shadow p-6 hover:border-primary transition-all"
          >
            <div className="text-4xl mb-3">＋</div>
            <div className="text-lg font-bold text-gray-800">Thêm tool mới</div>
            <div className="text-sm text-gray-400 mt-1">Tool mới phải dùng database cùng dạng (3 bảng users / licenses / logs trong 1 schema Supabase).</div>
          </button>
        </div>

        {showAddTool && (
          <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6 space-y-4">
            <h3 className="font-cute font-bold text-lg text-gray-800">＋ Thêm tool mới</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Tên tool *</label>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="VD: Tool Kích Hoạt Canva Pro" className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Icon (emoji)</label>
                <input value={newIcon} onChange={(e) => setNewIcon(e.target.value)} className={inputCls} />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-bold text-gray-700 mb-1">Mô tả ngắn</label>
                <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Schema Supabase * (tên 3 bảng sẽ là &lt;schema&gt;_users / _licenses / _logs)</label>
                <input value={newSchema} onChange={(e) => setNewSchema(e.target.value)} placeholder="VD: canva" className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Tiền tố key * (VD: NHC, GPM)</label>
                <input value={newPrefix} onChange={(e) => setNewPrefix(e.target.value.toUpperCase())} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Supabase URL</label>
                <input value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="https://xxx.supabase.co" className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Anon Key</label>
                <input value={newAnon} onChange={(e) => setNewAnon(e.target.value)} className={inputCls} />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-bold text-gray-700 mb-1">Service Role Key (cần để quản lý key, lưu vào database để máy khác dùng được)</label>
                <input value={newService} onChange={(e) => setNewService(e.target.value)} className={inputCls} />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-bold text-gray-700 mb-1">Các app con (không bắt buộc — chỉ tool có nhiều app như GPM mới cần). Mỗi dòng: mã | Tên hiển thị | Tiền tố key</label>
                <textarea
                  value={newScopes}
                  onChange={(e) => setNewScopes(e.target.value)}
                  rows={3}
                  placeholder={'all | Dùng chung tất cả app | GPM\ngpm517 | GPM Global 5.1.7 | GPM\nadspower | AdsPower Global | ADS\ngpm302 | GPM 3.0.2 | GPM'}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={handleAddTool} disabled={savingTool} className={btnPrimary}>Lưu tool mới</button>
              <button onClick={() => { setShowAddTool(false); setAddToolError(''); }} className={btnGhost}>Đóng</button>
            </div>
            {addToolError && (
              <p className="text-sm font-bold text-red-600 bg-red-50 border border-red-100 rounded-2xl px-4 py-3">❌ {addToolError}</p>
            )}
          </div>
        )}
      </div>
    );
  }

  // ================= TRANG QUẢN LÝ 1 TOOL =================
  const configured = isToolConfigured(active);
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6">
        <button onClick={backToGrid} className="text-sm font-bold text-gray-400 hover:text-primary mb-3">⬅️ Quay lại danh sách tool</button>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-cute font-bold text-gray-800">{active.icon} {active.name}</h1>
            <p className="text-gray-400 text-sm mt-1">{active.desc}</p>
          </div>
          <div className="text-sm font-bold">
            {connected === null && <span className="bg-yellow-100 text-yellow-700 px-3 py-1.5 rounded-full">🟡 Đang kiểm tra kết nối…</span>}
            {connected === true && <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-full">🟢 Đã kết nối Supabase</span>}
            {connected === false && <span className="bg-red-100 text-red-700 px-3 py-1.5 rounded-full">🔴 Chưa kết nối</span>}
          </div>
        </div>
        {connected === false && (
          <p className="mt-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
            Không kết nối được tới database của tool: {connectError} Bạn mở tab Cấu hình kiểm tra lại URL/key rồi bấm Lưu.
          </p>
        )}
        <div className="flex flex-wrap gap-2 mt-5 text-sm font-bold">
          <span className="bg-gray-100 text-gray-700 px-3 py-1.5 rounded-full">Tổng: {stats.total}</span>
          <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-full">Đang dùng: {stats.active}</span>
          <span className="bg-yellow-100 text-yellow-700 px-3 py-1.5 rounded-full">Tạm dừng: {stats.paused}</span>
          <span className="bg-red-100 text-red-700 px-3 py-1.5 rounded-full">Thu hồi: {stats.revoked}</span>
          <span className="bg-gray-200 text-gray-600 px-3 py-1.5 rounded-full">Hết hạn: {stats.expired}</span>
        </div>
        {/* Tab: tool nhiều app thì mỗi app 1 tab, rồi Users/Logs/Cấu hình */}
        <div className="flex flex-wrap gap-2 mt-5">
          {scoped ? (
            appTabs.map((s) => (
              <button
                key={s.value}
                onClick={() => switchTab(s.value)}
                className={`px-5 py-2.5 rounded-2xl font-bold transition-all ${tab === s.value ? 'bg-primary text-white shadow-md' : 'bg-white border-2 border-pink-100 text-gray-600 hover:border-primary'}`}
              >
                🚀 {s.label}
              </button>
            ))
          ) : (
            <button
              onClick={() => switchTab('keys')}
              className={`px-5 py-2.5 rounded-2xl font-bold transition-all ${tab === 'keys' ? 'bg-primary text-white shadow-md' : 'bg-white border-2 border-pink-100 text-gray-600 hover:border-primary'}`}
            >
              🔑 Key bản quyền
            </button>
          )}
          <button
            onClick={() => switchTab('users')}
            className={`px-5 py-2.5 rounded-2xl font-bold transition-all ${tab === 'users' ? 'bg-primary text-white shadow-md' : 'bg-white border-2 border-pink-100 text-gray-600 hover:border-primary'}`}
          >
            👥 Khách hàng
          </button>
          <button
            onClick={() => switchTab('logs')}
            className={`px-5 py-2.5 rounded-2xl font-bold transition-all ${tab === 'logs' ? 'bg-primary text-white shadow-md' : 'bg-white border-2 border-pink-100 text-gray-600 hover:border-primary'}`}
          >
            📜 Nhật ký
          </button>
          {hasCapCutPool && (
            <button
              onClick={() => switchTab('pool')}
              className={`px-5 py-2.5 rounded-2xl font-bold transition-all ${tab === 'pool' ? 'bg-primary text-white shadow-md' : 'bg-white border-2 border-pink-100 text-gray-600 hover:border-primary'}`}
            >
              🌊 Pool CapCut
            </button>
          )}
          <button
            onClick={() => switchTab('config')}
            className={`px-5 py-2.5 rounded-2xl font-bold transition-all ${tab === 'config' ? 'bg-primary text-white shadow-md' : 'bg-white border-2 border-pink-100 text-gray-600 hover:border-primary'}`}
          >
            ☁️ Cấu hình
          </button>
        </div>
      </div>

      {notice && (
        <div className={`rounded-2xl px-4 py-3 text-sm font-bold border ${notice.kind === 'ok' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-red-50 text-red-600 border-red-100'}`}>
          {notice.kind === 'ok' ? '✅ ' : '❌ '}{notice.text}
        </div>
      )}

      {/* Chưa cấu hình thì nhắc nhập Supabase thay vì hiện bảng trống */}
      {!configured && tab !== 'config' && (
        <div className="bg-yellow-50 border-2 border-yellow-100 rounded-[28px] p-6 text-center">
          <div className="text-4xl mb-3">⚙️</div>
          <p className="font-bold text-yellow-700">Tool này chưa nhập cấu hình Supabase.</p>
          <p className="text-sm text-yellow-600 mt-1">Bạn nhập URL + key Supabase của tool này 1 lần là dùng được (giống tab Cấu Hình Supabase ở tool PC).</p>
          <button onClick={() => switchTab('config')} className={`${btnPrimary} mt-4`}>Mở tab Cấu hình</button>
        </div>
      )}

      {/* ============ TAB KEY (hoặc tab 1 app con) ============ */}
      {configured && isKeysTab(tab) && (
        <div className="space-y-4">
          <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6">
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={keySearch}
                onChange={(e) => setKeySearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab); }}
                placeholder="Tìm key, mã máy, tên khách, liên hệ, ghi chú…"
                className={`${inputCls} flex-1 min-w-[220px]`}
              />
              <select value={keyStatus} onChange={(e) => { setKeyStatus(e.target.value); loadLicenses(active, keySearch, e.target.value, tab === 'keys' ? '' : tab); }} className={`${inputCls} w-auto`}>
                <option value="all">Tất cả trạng thái</option>
                <option value="active">Đang dùng</option>
                <option value="paused">Tạm dừng</option>
                <option value="revoked">Đã thu hồi</option>
                <option value="expired">Hết hạn</option>
              </select>
              <button onClick={() => loadLicenses(active, keySearch, keyStatus, tab === 'keys' ? '' : tab)} className={btnPrimary}>Tìm</button>
              <button onClick={() => { setShowCreate(!showCreate); setCreatedKey(null); }} className={btnPrimary}>＋ Tạo key mới</button>
            </div>

            {showCreate && (
              <form onSubmit={handleCreate} className="mt-6 border-t-2 border-pink-50 pt-6 space-y-4">
                <h3 className="font-cute font-bold text-lg text-gray-800">🔑 Tạo mã bản quyền mới{scoped ? ` — ${scopeLabel(active, tab)}` : ''}</h3>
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
                  {scoped && (
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer">
                        <input type="checkbox" checked={formScopeAll} onChange={(e) => setFormScopeAll(e.target.checked)} className="w-4 h-4 accent-pink-500" />
                        Cho phép Key dùng chung tất cả App
                      </label>
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Tên khách hàng *</label>
                    <input value={formName} onChange={(e) => setFormName(e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Zalo / SĐT / Liên hệ (không bắt buộc)</label>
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
                        onClick={() => selectPlan(p.key)}
                        className={`px-4 py-2 rounded-2xl font-bold border-2 transition-all ${formPlan === p.key ? 'border-primary bg-pink-50 text-primary' : 'border-pink-100 text-gray-600 hover:border-pink-200'}`}
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                  {formPlan === 'custom' && (
                    <div className="mt-3 flex items-center gap-2">
                      <label className="text-sm font-bold text-gray-700">Số ngày:</label>
                      <input type="number" min={1} value={formDays} onChange={(e) => { const v = Number(e.target.value) || 0; setFormDays(v); setFormLabel(autoLabelFor('custom', v, formStartOnActivation)); }} className={`${inputCls} w-32`} />
                    </div>
                  )}
                  <label className="mt-3 flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={formStartOnActivation} onChange={(e) => { const v = e.target.checked; setFormStartOnActivation(v); setFormLabel(autoLabelFor(formPlan, Number(formDays) || 0, v)); }} className="w-4 h-4 accent-pink-500" />
                    Đếm hạn khi kích hoạt (hạn chỉ bắt đầu tính từ lúc khách kích hoạt lần đầu)
                  </label>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Chữ hiển thị trên phần mềm khi kích hoạt (tự điền theo gói đã chọn, gõ lại được nếu muốn khác)</label>
                  <input value={formLabel} onChange={(e) => setFormLabel(e.target.value)} placeholder="VD: Pro vĩnh viễn" className={inputCls} />
                </div>
                <button type="submit" disabled={creating} className={btnPrimary}>{creating ? 'Đang tạo…' : `🔑 Tạo key${scoped ? ` ${scopeLabel(active, tab)}` : ''} & lưu vào database`}</button>
              </form>
            )}
          </div>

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
                    {scoped && <th className="px-4 py-3">Phạm vi</th>}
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
                        {scoped && <td className="px-4 py-3 text-gray-600">{scopeLabel(active, row.app_scope)}</td>}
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
                            <button onClick={() => openEditKey(row)} className="px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-600 text-xs font-bold hover:bg-blue-100">Gia hạn / Sửa</button>
                            <button onClick={() => handleResetHwid(row)} className="px-2.5 py-1.5 rounded-xl bg-gray-100 text-gray-600 text-xs font-bold hover:bg-gray-200">Reset HWID</button>
                            {row.status !== 'active' && <button onClick={() => handleSetStatus(row, 'active')} className="px-2.5 py-1.5 rounded-xl bg-green-50 text-green-700 text-xs font-bold hover:bg-green-100">Mở khóa</button>}
                            {row.status === 'active' && <button onClick={() => handleSetStatus(row, 'paused')} className="px-2.5 py-1.5 rounded-xl bg-yellow-50 text-yellow-700 text-xs font-bold hover:bg-yellow-100">Tạm dừng</button>}
                            {row.status !== 'revoked' && <button onClick={() => handleSetStatus(row, 'revoked')} className="px-2.5 py-1.5 rounded-xl bg-orange-50 text-orange-700 text-xs font-bold hover:bg-orange-100">Thu hồi / Ban</button>}
                            <button onClick={() => copyText(row.license_key)} className="px-2.5 py-1.5 rounded-xl bg-teal-50 text-teal-700 text-xs font-bold hover:bg-teal-100">Copy Key</button>
                            <button onClick={() => openLogsForKey(row.license_key)} className="px-2.5 py-1.5 rounded-xl bg-purple-50 text-purple-600 text-xs font-bold hover:bg-purple-100">Xem Log</button>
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
      {configured && tab === 'users' && (
        <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') loadUsers(active, userSearch); }}
              placeholder="Tìm khách theo tên, liên hệ, email, ghi chú…"
              className={`${inputCls} flex-1 min-w-[220px]`}
            />
            <button onClick={() => loadUsers(active, userSearch)} className={btnPrimary}>Tìm</button>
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
      {configured && tab === 'logs' && (
        <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={logKey}
              onChange={(e) => setLogKey(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') loadLogs(active, logKey); }}
              placeholder="Lọc theo mã bản quyền (để trống = xem tất cả)…"
              className={`${inputCls} flex-1 min-w-[220px]`}
            />
            <button onClick={() => loadLogs(active, logKey)} className={btnPrimary}>Tải nhật ký</button>
            {logKey && <button onClick={() => { setLogKey(''); loadLogs(active, ''); }} className={btnGhost}>Xem tất cả</button>}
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

      {/* ============ TAB POOL CAPCUT ============ */}
      {configured && tab === 'pool' && hasCapCutPool && (() => {
        const nowMs = Date.now();
        const enabledCount = poolAccounts.filter((a) => a.enabled).length;
        const cooldownCount = poolAccounts.filter((a) => a.enabled && a.cooldown_until && Date.parse(a.cooldown_until) > nowMs).length;
        const totalOk = poolAccounts.reduce((s, a) => s + (Number(a.ok_count) || 0), 0);
        const totalFail = poolAccounts.reduce((s, a) => s + (Number(a.fail_count) || 0), 0);
        return (
          <div className="space-y-4">
            {poolTableMissing && (
              <div className="bg-yellow-50 border-2 border-yellow-100 rounded-[28px] p-5 text-sm text-yellow-800 space-y-1">
                <div className="font-bold">Chưa có bảng Pool trên Supabase schema <span className="font-mono">capcut</span>.</div>
                <div>Mở Supabase Dashboard → SQL Editor → chạy file <span className="font-mono font-bold">01_capcut_pool_schema.sql</span> 1 lần, rồi bấm Làm mới.</div>
              </div>
            )}

            <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-cute font-bold text-lg text-gray-800">🌊 Kho Tài Khoản CapCut Pro Pool (Auto Captions)</h3>
                  <p className="text-xs text-gray-400 mt-0.5">Cookie/Token lưu ẩn trong bảng bảo mật RLS trên Supabase, trình duyệt và máy khách không bao giờ đọc ngược lại được.</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-bold">
                  <span className="bg-gray-100 text-gray-700 px-3 py-1.5 rounded-full">Tổng: {poolAccounts.length}</span>
                  <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-full">Đang bật: {enabledCount}</span>
                  <span className="bg-yellow-100 text-yellow-700 px-3 py-1.5 rounded-full">Cooldown: {cooldownCount}</span>
                  <span className="bg-blue-100 text-blue-700 px-3 py-1.5 rounded-full">OK: {totalOk}</span>
                  <span className="bg-red-100 text-red-700 px-3 py-1.5 rounded-full">Lỗi: {totalFail}</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">
                  Dán tài khoản Pro hàng loạt (mỗi dòng 1 acc: <span className="font-mono text-xs text-primary">sessionid|x-tt-token|sg1|ten_goi_nho</span> hoặc dán nguyên chuỗi <span className="font-mono text-xs">sessionid=...</span>)
                </label>
                <textarea
                  value={poolBulkText}
                  onChange={(e) => setPoolBulkText(e.target.value)}
                  rows={4}
                  placeholder={'sessionid_pro_1|x_tt_token_1|sg1|AccPro_01\nsessionid_pro_2|x_tt_token_2|sg1|AccPro_02'}
                  className={`${inputCls} font-mono text-xs`}
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <button onClick={handleAddPoolBulk} disabled={addingPool} className={btnPrimary}>
                  {addingPool ? 'Đang nạp…' : '＋ Nạp acc vào Pool'}
                </button>
                <button onClick={() => loadPoolAccounts(active)} disabled={loading} className={btnGhost}>🔄 Làm mới</button>
                <button onClick={handleResetPoolCooldowns} className={btnGhost}>🧹 Xóa toàn bộ Cooldown</button>
              </div>
            </div>

            <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow overflow-x-auto">
              {loading ? (
                <p className="p-6 text-gray-400 font-bold">Đang tải…</p>
              ) : poolAccounts.length === 0 ? (
                <p className="p-6 text-gray-400 font-bold">Chưa có tài khoản Pro nào trong Pool. Dán acc ở khung trên rồi bấm “Nạp acc vào Pool”.</p>
              ) : (
                <table className="w-full text-sm min-w-[780px]">
                  <thead>
                    <tr className="text-left text-gray-400 border-b-2 border-pink-50">
                      <th className="px-4 py-3">Nhãn acc</th>
                      <th className="px-4 py-3">IDC</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3">OK / Lỗi</th>
                      <th className="px-4 py-3">Lần dùng gần nhất</th>
                      <th className="px-4 py-3">Lỗi gần nhất</th>
                      <th className="px-4 py-3">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {poolAccounts.map((acc) => {
                      const cdSec = acc.cooldown_until ? Math.max(0, Math.floor((Date.parse(acc.cooldown_until) - nowMs) / 1000)) : 0;
                      const armKey = `pool:${acc.id}`;
                      return (
                        <tr key={acc.id} className="border-b border-pink-50 hover:bg-pink-50/40">
                          <td className="px-4 py-3 font-bold text-gray-800">{acc.label}</td>
                          <td className="px-4 py-3 font-mono text-xs text-gray-600">{acc.tt_target_idc || 'sg1'}</td>
                          <td className="px-4 py-3">
                            {!acc.enabled ? (
                              <span className="px-2 py-1 rounded-full text-xs font-bold bg-gray-200 text-gray-600">Đang tắt</span>
                            ) : cdSec > 0 ? (
                              <span className="px-2 py-1 rounded-full text-xs font-bold bg-yellow-100 text-yellow-700">Cooldown {cdSec}s</span>
                            ) : (
                              <span className="px-2 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700">Sẵn sàng</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">
                            <span className="text-green-700 font-bold">{acc.ok_count ?? 0}</span>
                            <span className="text-gray-400"> / </span>
                            <span className="text-red-600 font-bold">{acc.fail_count ?? 0}</span>
                          </td>
                          <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                            {acc.last_used_at && Date.parse(acc.last_used_at) > 86400000 ? fmtDateTime(acc.last_used_at) : '—'}
                          </td>
                          <td className="px-4 py-3 text-xs text-red-500 max-w-[220px] truncate" title={acc.last_error || ''}>
                            {acc.last_error || '—'}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                onClick={() => handleTogglePool(acc)}
                                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold ${acc.enabled ? 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100' : 'bg-green-50 text-green-700 hover:bg-green-100'}`}
                              >
                                {acc.enabled ? 'Tắt' : 'Bật lại'}
                              </button>
                              <button
                                onClick={() => handleDeletePool(acc)}
                                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold ${armedDelete === armKey ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}
                              >
                                {armedDelete === armKey ? 'Bấm lại để xóa' : 'Xóa'}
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
        );
      })()}

      {/* ============ TAB CẤU HÌNH ============ */}
      {tab === 'config' && (
        <div className="bg-white rounded-[28px] border-2 border-pink-100 shadow p-6 space-y-4">
          <h3 className="font-cute font-bold text-lg text-gray-800">☁️ Cấu hình Supabase — {active.name}</h3>
          <p className="text-sm text-gray-400">Nhập URL + key Supabase của tool này 1 lần là dùng được (giống tab Cấu Hình Supabase ở tool PC). Cấu hình lưu vào database, máy nào đăng nhập admin cũng dùng được. Key không nằm trong code web.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Tên tool</label>
              <input value={cfgName} onChange={(e) => setCfgName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Icon (emoji)</label>
              <input value={cfgIcon} onChange={(e) => setCfgIcon(e.target.value)} className={inputCls} />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-bold text-gray-700 mb-1">Mô tả ngắn</label>
              <input value={cfgDesc} onChange={(e) => setCfgDesc(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Supabase URL *</label>
              <input value={cfgUrl} onChange={(e) => setCfgUrl(e.target.value)} placeholder="https://xxx.supabase.co" className={inputCls} />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Schema * (3 bảng &lt;schema&gt;_users / _licenses / _logs)</label>
              <input value={cfgSchema} onChange={(e) => setCfgSchema(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Anon Key</label>
              <input value={cfgAnon} onChange={(e) => setCfgAnon(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Tiền tố key * (VD: NHC)</label>
              <input value={cfgPrefix} onChange={(e) => setCfgPrefix(e.target.value.toUpperCase())} className={inputCls} />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-bold text-gray-700 mb-1">Service Role Key * (cần để quản lý key)</label>
              <div className="flex gap-2">
                <input type={showKeys ? 'text' : 'password'} value={cfgService} onChange={(e) => setCfgService(e.target.value)} className={inputCls} />
                <button type="button" onClick={() => setShowKeys(!showKeys)} className={btnGhost}>{showKeys ? 'Ẩn' : 'Hiện'}</button>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-bold text-gray-700 mb-1">Các app con (không bắt buộc — chỉ tool có nhiều app như GPM mới cần). Mỗi dòng: mã | Tên hiển thị | Tiền tố key</label>
              <textarea
                value={cfgScopes}
                onChange={(e) => setCfgScopes(e.target.value)}
                rows={4}
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={handleSaveConfig} className={btnPrimary}>💾 Lưu cấu hình & kiểm tra kết nối</button>
            <button onClick={handleTestConfig} disabled={testingCfg} className={btnGhost}>{testingCfg ? 'Đang test…' : '🔌 Test kết nối'}</button>
            <button
              onClick={handleDeleteTool}
              className={`px-5 py-2.5 rounded-2xl font-bold shadow-lg transition-all ${armedDelete === active.id ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}
            >
              {armedDelete === active.id ? 'Bấm lại để xóa tool này' : '🗑️ Xóa tool này'}
            </button>
          </div>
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
              {scoped && (
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Phần mềm áp dụng</label>
                  <select value={editScope} onChange={(e) => setEditScope(e.target.value)} className={inputCls}>
                    {active.scopes!.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
              )}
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
                <label className="block text-sm font-bold text-gray-700 mb-1">Zalo / SĐT / Liên hệ (không bắt buộc)</label>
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
