// api/tool.ts — Vercel Serverless Function: cổng quản trị key/user/log
// cho 2 tool (CapCut Pro 9.9.0 + GPM Login/AdsPower) qua Supabase REST.
//
// Vì sao phải có function này thay vì gọi Supabase thẳng từ web:
// - Cả 2 schema (capcut, gpm) đều bật RLS chặn toàn bộ quyền của
//   anon/authenticated, chỉ service_role mới đọc/ghi được. Key
//   service_role mà nhúng vào code web thì ai cũng đọc được từ file
//   JS (đúng kiểu rò rỉ đã gặp ở Firestore), nên nó chỉ nằm ở phía
//   server, trong env vars của Vercel (TOOL_SUPABASE_URL,
//   TOOL_SUPABASE_SERVICE_KEY). Frontend chỉ gọi function này.
// - Function chỉ nhận đúng 1 admin: username gửi kèm header
//   x-tool-admin phải khớp TOOL_ADMIN_USER (mặc định là username
//   admin chính của shop). Đây là mức bảo mật username-only giống
//   hệt cổng đăng nhập của shop, không phải khóa cứng.
//
// Logic key/gói/hạn được port y hệt từ code Python gốc
// (unlock_capcut.py / gpm_core.py): cùng bảng chữ cái sinh key,
// cùng PLAN_DEFINITIONS, cùng cách tính expires_at + display_label,
// cùng cách ghi log admin (pc_name "ADMIN", os_user "AdminTool").
// Không có secret nào khác ở đây: HWID do tool desktop tính, web
// chỉ nhận HWID gõ tay hoặc "AUTO".

const ENV = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

const SUPABASE_URL = (ENV.TOOL_SUPABASE_URL || '').replace(/\/$/, '');
const SERVICE_KEY = ENV.TOOL_SUPABASE_SERVICE_KEY || '';
// Username admin duy nhất được phép gọi function này. Mặc định là
// admin chính của shop (đã ghi cứng ở LoginForm.tsx).
const ADMIN_USER = ENV.TOOL_ADMIN_USER || 'dinhtom';

type ToolKind = 'capcut' | 'gpm';

const TOOLS: Record<ToolKind, { schema: string; tablePrefix: string }> = {
  capcut: { schema: 'capcut', tablePrefix: 'capcut' },
  gpm: { schema: 'gpm', tablePrefix: 'gpm' },
};

// Gói hạn — port từ PLAN_DEFINITIONS trong code Python gốc.
const PLANS: Record<string, { label: string; days: number }> = {
  lifetime: { label: 'Pro vĩnh viễn', days: 0 },
  '1m': { label: 'Pro 1 tháng', days: 30 },
  '3m': { label: 'Pro 3 tháng', days: 90 },
  '6m': { label: 'Pro 6 tháng', days: 180 },
  '1y': { label: 'Pro 1 năm', days: 365 },
  '2y': { label: 'Pro 2 năm', days: 730 },
  '3y': { label: 'Pro 3 năm', days: 1095 },
  '5y': { label: 'Pro 5 năm', days: 1825 },
  custom: { label: 'Pro bản quyền', days: 0 },
};

const PLAN_OPTIONS = [
  { key: 'lifetime', title: 'Vĩnh viễn' },
  { key: '1m', title: '1 Tháng' },
  { key: '3m', title: '3 Tháng' },
  { key: '6m', title: '6 Tháng' },
  { key: '1y', title: '1 Năm' },
  { key: '2y', title: '2 Năm' },
  { key: '3y', title: '3 Năm' },
  { key: '5y', title: '5 Năm' },
  { key: 'custom', title: 'Tùy chỉnh ngày' },
];

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomKeyPart(): string {
  const buf = new Uint8Array(4);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (b) => KEY_ALPHABET[b % KEY_ALPHABET.length]).join('');
}

function fmtDateVN(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

function toIsoNoMs(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

// Port compute_plan_expiry() từ code Python gốc.
function computePlanExpiry(planKey: string, customDays: number, startOnActivation: boolean) {
  const key = PLANS[planKey] ? planKey : 'custom';
  const preset = PLANS[key].days;
  const days = key === 'lifetime' && !(customDays > 0) ? 0 : customDays > 0 ? customDays : preset;
  if (days <= 0) {
    return { plan_key: key, duration_days: 0, expires_at: null as string | null, expire_date_str: 'Vĩnh viễn', display_label: 'Pro vĩnh viễn' };
  }
  const base = key === 'custom' ? `Pro ${days} ngày` : PLANS[key].label;
  if (startOnActivation) {
    return { plan_key: key, duration_days: days, expires_at: null as string | null, expire_date_str: `${days} ngày kể từ lúc kích hoạt`, display_label: `${base} • Hạn: {{DATE}}` };
  }
  const expire = new Date(Date.now() + days * 86400 * 1000);
  const expStr = fmtDateVN(expire);
  return { plan_key: key, duration_days: days, expires_at: toIsoNoMs(expire), expire_date_str: expStr, display_label: `${base} • Hạn: ${expStr}` };
}

// --- Supabase REST (port SupabaseClient._request) ---
class SbError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function sbRequest(schema: string, method: string, path: string, body?: unknown, prefer?: string): Promise<any> {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    throw new SbError(0, 'Chưa cấu hình Supabase trên server (thiếu TOOL_SUPABASE_URL hoặc TOOL_SUPABASE_SERVICE_KEY trong Environment Variables của Vercel).');
  }
  const headers: Record<string, string> = {
    apikey: SERVICE_KEY,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (method === 'GET') {
    headers['Accept-Profile'] = schema;
  } else {
    headers['Content-Profile'] = schema;
    headers['Accept-Profile'] = schema;
  }
  if (SERVICE_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SERVICE_KEY}`;
  }
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}/rest/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    let msg = text;
    try {
      const parsed = JSON.parse(text);
      msg = parsed.message || parsed.hint || parsed.error_description || text;
    } catch {
      // Giữ nguyên text lỗi.
    }
    throw new SbError(res.status, `Supabase HTTP ${res.status}: ${msg}`);
  }
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function tables(tool: ToolKind) {
  const p = TOOLS[tool].tablePrefix;
  return { users: `${p}_users`, licenses: `${p}_licenses`, logs: `${p}_activation_logs` };
}

function esc(v: string): string {
  return encodeURIComponent(v);
}

async function insertAdminLog(tool: ToolKind, licenseKey: string, hwid: string, eventType: string, detail: string): Promise<void> {
  const t = tables(tool);
  try {
    await sbRequest(TOOLS[tool].schema, 'POST', `/${t.logs}`, {
      license_key: licenseKey,
      hwid: hwid || 'AUTO',
      pc_name: 'ADMIN',
      os_user: 'AdminTool',
      event_type: eventType,
      detail,
    }, 'return=minimal');
  } catch {
    // Ghi log hỏng thì không làm hỏng thao tác chính.
  }
}

// Chỉ cho các field này đi qua khi sửa key/user, tránh ghi bậy.
const LICENSE_EDIT_FIELDS = ['customer_name', 'customer_contact', 'hwid', 'status', 'expires_at', 'display_label', 'notes', 'plan_key', 'duration_days', 'app_scope'];
const USER_EDIT_FIELDS = ['full_name', 'contact', 'email', 'status', 'notes'];

function pickFields(src: Record<string, unknown>, allowed: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of allowed) {
    if (src[k] !== undefined) out[k] = src[k];
  }
  return out;
}

async function handleAction(tool: ToolKind, action: string, p: Record<string, any>): Promise<any> {
  const t = tables(tool);
  const schema = TOOLS[tool].schema;

  switch (action) {
    case 'ping': {
      await sbRequest(schema, 'GET', `/${t.users}?select=id&limit=1`);
      await sbRequest(schema, 'GET', `/${t.licenses}?select=id&limit=1`);
      return { ok: true };
    }

    case 'listLicenses': {
      const params = ['select=*', 'order=created_at.desc', `limit=${Math.min(Math.max(Number(p.limit) || 250, 1), 500)}`];
      if (p.status && p.status !== 'all') params.push(`status=eq.${esc(String(p.status))}`);
      const q = String(p.search || '').trim();
      if (q) {
        const enc = esc(`*${q}*`);
        params.push(`or=(license_key.ilike.${enc},hwid.ilike.${enc},customer_name.ilike.${enc},customer_contact.ilike.${enc},notes.ilike.${enc})`);
      }
      const rows = (await sbRequest(schema, 'GET', `/${t.licenses}?${params.join('&')}`)) || [];
      return { rows };
    }

    case 'createLicense': {
      const hwidRaw = String(p.hwid || '').trim().toUpperCase();
      const hwid = !hwidRaw || hwidRaw === 'AUTO' ? 'AUTO' : hwidRaw;
      const plan = computePlanExpiry(String(p.plan_key || 'lifetime'), Number(p.custom_days) || 0, p.start_on_activation === true);
      const prefix = tool === 'capcut' ? 'NHC' : p.app_scope === 'adspower' ? 'ADS' : 'GPM';
      const licenseKey = `${prefix}-${randomKeyPart()}-${randomKeyPart()}-${randomKeyPart()}`;
      const record: Record<string, unknown> = {
        license_key: licenseKey,
        hwid,
        customer_name: String(p.customer_name || '').trim(),
        customer_contact: String(p.customer_contact || '').trim(),
        plan_key: plan.plan_key,
        duration_days: plan.duration_days,
        display_label: String(p.display_label || '').trim() || plan.display_label,
        status: 'active',
        expires_at: plan.expires_at,
        notes: String(p.notes || '').trim(),
      };
      if (tool === 'gpm') record.app_scope = p.app_scope === 'adspower' || p.app_scope === 'gpm302' || p.app_scope === 'gpm517' ? p.app_scope : 'all';
      const rows = await sbRequest(schema, 'POST', `/${t.licenses}?on_conflict=license_key`, record, 'resolution=merge-duplicates,return=representation');
      const row = Array.isArray(rows) ? rows[0] : rows;
      await insertAdminLog(tool, licenseKey, hwid, 'admin_create', `Tạo key ${plan.plan_key}${plan.expires_at ? ', hạn ' + plan.expire_date_str : ', vĩnh viễn'} (web)`);
      return { row: row || record, expire_date_str: plan.expire_date_str };
    }

    case 'updateLicense': {
      const key = String(p.license_key || '').trim();
      if (!key) throw new SbError(400, 'Thiếu license_key.');
      const updates = pickFields(p.updates || {}, LICENSE_EDIT_FIELDS);
      updates.updated_at = new Date().toISOString();
      const rows = await sbRequest(schema, 'PATCH', `/${t.licenses}?license_key=eq.${esc(key)}`, updates, 'return=representation');
      const row = Array.isArray(rows) ? rows[0] : rows;
      await insertAdminLog(tool, key, String((row && row.hwid) || ''), 'admin_update', 'Sửa key (web)');
      return { row };
    }

    case 'setLicenseStatus': {
      const key = String(p.license_key || '').trim();
      const status = String(p.status || '');
      if (!key || !['active', 'paused', 'revoked'].includes(status)) throw new SbError(400, 'Trạng thái không hợp lệ.');
      const rows = await sbRequest(schema, 'PATCH', `/${t.licenses}?license_key=eq.${esc(key)}`, { status, updated_at: new Date().toISOString() }, 'return=representation');
      const row = Array.isArray(rows) ? rows[0] : rows;
      await insertAdminLog(tool, key, String((row && row.hwid) || ''), 'admin_update', `Đổi trạng thái key thành ${status} (web)`);
      return { row };
    }

    case 'resetHwid': {
      const key = String(p.license_key || '').trim();
      if (!key) throw new SbError(400, 'Thiếu license_key.');
      const rows = await sbRequest(schema, 'PATCH', `/${t.licenses}?license_key=eq.${esc(key)}`, { hwid: 'AUTO', updated_at: new Date().toISOString() }, 'return=representation');
      const row = Array.isArray(rows) ? rows[0] : rows;
      await insertAdminLog(tool, key, 'AUTO', 'admin_update', 'Reset mã máy về AUTO (web)');
      return { row };
    }

    case 'extendLicense': {
      const key = String(p.license_key || '').trim();
      if (!key) throw new SbError(400, 'Thiếu license_key.');
      const rows = await sbRequest(schema, 'GET', `/${t.licenses}?license_key=eq.${esc(key)}&select=*&limit=1`);
      const cur = Array.isArray(rows) ? rows[0] : rows;
      if (!cur) throw new SbError(404, 'Không tìm thấy key.');
      let expiresAt: string | null;
      let label: string;
      if (p.lifetime === true) {
        expiresAt = null;
        label = 'Pro vĩnh viễn';
      } else {
        const addDays = Number(p.add_days) || 0;
        if (addDays <= 0) throw new SbError(400, 'Số ngày gia hạn không hợp lệ.');
        const baseTs = cur.expires_at ? new Date(cur.expires_at).getTime() : Date.now();
        const startTs = Math.max(baseTs, Date.now());
        const expire = new Date(startTs + addDays * 86400 * 1000);
        expiresAt = toIsoNoMs(expire);
        const expStr = fmtDateVN(expire);
        const planKey = String(cur.plan_key || 'custom');
        const baseLabel = planKey === 'custom' ? `Pro ${Number(cur.duration_days) || 0} ngày` : (PLANS[planKey]?.label || 'Pro bản quyền');
        label = `${baseLabel} • Hạn: ${expStr}`;
      }
      const upd = await sbRequest(schema, 'PATCH', `/${t.licenses}?license_key=eq.${esc(key)}`, { expires_at: expiresAt, display_label: label, status: 'active', updated_at: new Date().toISOString() }, 'return=representation');
      const row = Array.isArray(upd) ? upd[0] : upd;
      await insertAdminLog(tool, key, String(cur.hwid || ''), 'admin_update', `Gia hạn key ${p.lifetime === true ? 'vĩnh viễn' : '+' + Number(p.add_days) + ' ngày'} (web)`);
      return { row };
    }

    case 'deleteLicense': {
      const key = String(p.license_key || '').trim();
      if (!key) throw new SbError(400, 'Thiếu license_key.');
      await sbRequest(schema, 'DELETE', `/${t.licenses}?license_key=eq.${esc(key)}`);
      return { ok: true };
    }

    case 'listUsers': {
      const params = ['select=*', 'order=created_at.desc', `limit=${Math.min(Math.max(Number(p.limit) || 250, 1), 500)}`];
      const q = String(p.search || '').trim();
      if (q) {
        const enc = esc(`*${q}*`);
        params.push(`or=(full_name.ilike.${enc},contact.ilike.${enc},email.ilike.${enc},notes.ilike.${enc})`);
      }
      const rows = (await sbRequest(schema, 'GET', `/${t.users}?${params.join('&')}`)) || [];
      return { rows };
    }

    case 'createUser': {
      const record = {
        full_name: String(p.full_name || '').trim(),
        contact: String(p.contact || '').trim(),
        email: String(p.email || '').trim() || null,
        status: 'active',
        notes: String(p.notes || '').trim(),
      };
      if (!record.full_name || !record.contact) throw new SbError(400, 'Nhập đủ tên khách và liên hệ.');
      const rows = await sbRequest(schema, 'POST', `/${t.users}`, record, 'return=representation');
      return { row: Array.isArray(rows) ? rows[0] : rows };
    }

    case 'updateUser': {
      const id = String(p.id || '').trim();
      if (!id) throw new SbError(400, 'Thiếu id khách.');
      const updates = pickFields(p.updates || {}, USER_EDIT_FIELDS);
      updates.updated_at = new Date().toISOString();
      const rows = await sbRequest(schema, 'PATCH', `/${t.users}?id=eq.${esc(id)}`, updates, 'return=representation');
      return { row: Array.isArray(rows) ? rows[0] : rows };
    }

    case 'deleteUser': {
      const id = String(p.id || '').trim();
      if (!id) throw new SbError(400, 'Thiếu id khách.');
      await sbRequest(schema, 'DELETE', `/${t.users}?id=eq.${esc(id)}`);
      return { ok: true };
    }

    case 'listLogs': {
      const params = ['select=*', 'order=created_at.desc', `limit=${Math.min(Math.max(Number(p.limit) || 200, 1), 500)}`];
      const k = String(p.license_key || '').trim();
      if (k) params.push(`license_key=eq.${esc(k)}`);
      const rows = (await sbRequest(schema, 'GET', `/${t.logs}?${params.join('&')}`)) || [];
      return { rows };
    }

    default:
      throw new SbError(400, `Action không hỗ trợ: ${action}`);
  }
}

export default async function handler(req: any, res: any) {
  try {
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Chỉ nhận POST.' });
      return;
    }
    // Chỉ admin chính của shop mới được gọi. Username lấy từ phiên
    // đăng nhập của web (localStorage), gửi kèm header.
    const caller = String(req.headers?.['x-tool-admin'] || '').trim();
    if (!caller || caller.toLowerCase() !== ADMIN_USER.toLowerCase()) {
      res.status(403).json({ ok: false, error: 'Bạn không có quyền dùng trang này.' });
      return;
    }
    let body: Record<string, any> = {};
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body);
      } catch {
        body = {};
      }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body;
    }
    const tool = String(body.tool || '');
    if (tool !== 'capcut' && tool !== 'gpm') {
      res.status(400).json({ ok: false, error: 'Thiếu tool (capcut/gpm).' });
      return;
    }
    const action = String(body.action || '');
    if (!action) {
      res.status(400).json({ ok: false, error: 'Thiếu action.' });
      return;
    }
    const result = await handleAction(tool, action, body);
    res.status(200).json({ ok: true, ...result });
  } catch (err: any) {
    const status = err instanceof SbError && err.status > 0 ? err.status : 500;
    res.status(status).json({ ok: false, error: err?.message || 'Lỗi không xác định.' });
  }
}
