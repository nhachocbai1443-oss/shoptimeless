// utils/toolApi.ts — Quản lý key/user/log của 1 tool qua cầu nối
// /api/tool (Vercel Function, chạy phía server).
//
// KHÔNG gọi thẳng Supabase từ trình duyệt: Supabase chặn key bí mật
// (service_role / sb_secret_*) khi request đi từ trình duyệt (trả
// 401 "Forbidden use of secret API key in browser") dù key đúng.
// Tool PC gọi được vì nó không phải trình duyệt. Function phía
// server không gửi Origin nên Supabase chấp nhận key, rồi chuyển
// tiếp request sang Supabase và trả kết quả về.
//
// Cấu hình (URL + key) lấy từ utils/toolConfig.ts — admin nhập 1
// lần ở tab Cấu hình, lưu trong localStorage của trình duyệt admin,
// gửi kèm trong MỖI request tới /api/tool; function không lưu key.
// Sinh key + tính hạn ở ngay frontend (không liên quan secret),
// port y hệt code Python gốc của 2 tool (cùng bảng chữ cái sinh
// key, cùng gói hạn, cùng cách ghi log admin).

import { ToolLicense, ToolLog, ToolPoolAccount, ToolUser, TOOL_PLAN_DAYS, TOOL_PLAN_LABELS } from '../types';
import { ToolConfig, isToolConfigured, toolTables, scopePrefix } from './toolConfig';

// --- Sinh key + tính hạn (port từ unlock_capcut.py / gpm_core.py) ---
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

export function computePlanExpiry(planKey: string, customDays: number, startOnActivation: boolean) {
  const key = TOOL_PLAN_LABELS[planKey] ? planKey : 'custom';
  const preset = TOOL_PLAN_DAYS[key] ?? 0;
  const days = key === 'lifetime' && !(customDays > 0) ? 0 : customDays > 0 ? customDays : preset;
  if (days <= 0) {
    return { plan_key: key, duration_days: 0, expires_at: null as string | null, expire_date_str: 'Vĩnh viễn', display_label: 'Pro vĩnh viễn' };
  }
  if (startOnActivation) {
    return { plan_key: key, duration_days: days, expires_at: null as string | null, expire_date_str: `${days} ngày kể từ lúc kích hoạt`, display_label: 'Gia hạn vào {{DATE}}' };
  }
  const expire = new Date(Date.now() + days * 86400 * 1000);
  const expStr = fmtDateVN(expire);
  return { plan_key: key, duration_days: days, expires_at: toIsoNoMs(expire), expire_date_str: expStr, display_label: `Gia hạn vào ${expStr}` };
}

// --- Gọi Supabase qua cầu nối /api/tool ---
class SbError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function esc(v: string): string {
  return encodeURIComponent(v);
}

const LICENSE_EDIT_FIELDS = ['customer_name', 'customer_contact', 'hwid', 'status', 'expires_at', 'display_label', 'notes', 'plan_key', 'duration_days', 'app_scope'];
const USER_EDIT_FIELDS = ['full_name', 'contact', 'email', 'status', 'notes'];

function pickFields(src: Record<string, unknown>, allowed: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of allowed) {
    if (src[k] !== undefined) out[k] = src[k];
  }
  return out;
}

// Tạo 1 bộ API cho admin đang đăng nhập (username gửi kèm header
// để function kiểm tra quyền). ToolAdmin gọi
// createToolApi(user.username) 1 lần rồi dùng bộ này cho mọi thao tác.
export function createToolApi(admin: string) {
  async function sbRequest(cfg: ToolConfig, method: string, path: string, body?: unknown, prefer?: string): Promise<any> {
    if (!isToolConfigured(cfg)) {
      throw new SbError(0, 'Tool này chưa nhập cấu hình Supabase. Bạn mở tab Cấu hình nhập URL + key rồi lưu lại.');
    }
    let res: Response;
    try {
      res = await fetch('/api/tool', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tool-admin': admin,
        },
        body: JSON.stringify({
          url: cfg.supabaseUrl,
          service_key: cfg.serviceKey,
          schema: cfg.schema,
          method,
          path,
          body: body === undefined ? undefined : body,
          prefer,
        }),
      });
    } catch {
      throw new SbError(-1, 'Không gọi được tới server của web. Bạn tải lại trang rồi thử lại.');
    }
    let parsed: any = null;
    try {
      parsed = await res.json();
    } catch {
      throw new SbError(res.status, `Máy chủ trả về lỗi HTTP ${res.status}.`);
    }
    if (!parsed || parsed.ok !== true) {
      const msg = (parsed && parsed.error) || `Lỗi HTTP ${res.status}.`;
      throw new SbError(res.status, String(msg));
    }
    return parsed.data;
  }

  async function insertAdminLog(cfg: ToolConfig, licenseKey: string, hwid: string, eventType: string, detail: string): Promise<void> {
    const t = toolTables(cfg);
    try {
      await sbRequest(cfg, 'POST', `/${t.logs}`, {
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

  return {
    ping: async (cfg: ToolConfig) => {
      const t = toolTables(cfg);
      await sbRequest(cfg, 'GET', `/${t.users}?select=id&limit=1`);
      await sbRequest(cfg, 'GET', `/${t.licenses}?select=id&limit=1`);
      return { ok: true };
    },

    listLicenses: async (cfg: ToolConfig, search = '', status = 'all', limit = 250, scopeFilter = '') => {
      const t = toolTables(cfg);
      const params = ['select=*', 'order=created_at.desc', `limit=${Math.min(Math.max(limit || 250, 1), 500)}`];
      if (status && status !== 'all') params.push(`status=eq.${esc(status)}`);
      // Tab của 1 app con (vd GPM 5.1.7): hiện key của app đó + key
      // dùng chung tất cả app (scope 'all').
      if (scopeFilter) {
        params.push(`or=(app_scope.eq.${esc(scopeFilter)},app_scope.eq.all)`);
      }
      const q = search.trim();
      if (q) {
        const enc = esc(`*${q}*`);
        params.push(`or=(license_key.ilike.${enc},hwid.ilike.${enc},customer_name.ilike.${enc},customer_contact.ilike.${enc},notes.ilike.${enc})`);
      }
      const rows = (await sbRequest(cfg, 'GET', `/${t.licenses}?${params.join('&')}`)) || [];
      return { rows: rows as ToolLicense[] };
    },

    createLicense: async (cfg: ToolConfig, form: {
      hwid: string;
      customer_name: string;
      customer_contact: string;
      notes: string;
      plan_key: string;
      custom_days: number;
      start_on_activation: boolean;
      display_label: string;
      app_scope?: string;
    }) => {
      const t = toolTables(cfg);
      const hwidRaw = form.hwid.trim().toUpperCase();
      const hwid = !hwidRaw || hwidRaw === 'AUTO' ? 'AUTO' : hwidRaw;
      const plan = computePlanExpiry(form.plan_key, form.custom_days, form.start_on_activation);
      const prefix = scopePrefix(cfg, form.app_scope);
      const licenseKey = `${prefix}-${randomKeyPart()}-${randomKeyPart()}-${randomKeyPart()}`;
      const record: Record<string, unknown> = {
        license_key: licenseKey,
        hwid,
        customer_name: form.customer_name.trim(),
        customer_contact: form.customer_contact.trim(),
        plan_key: plan.plan_key,
        duration_days: plan.duration_days,
        display_label: form.display_label.trim() || plan.display_label,
        status: 'active',
        expires_at: plan.expires_at,
        notes: form.notes.trim(),
      };
      if (cfg.scopes && cfg.scopes.length > 0) {
        record.app_scope = form.app_scope || 'all';
      }
      const rows = await sbRequest(cfg, 'POST', `/${t.licenses}?on_conflict=license_key`, record, 'resolution=merge-duplicates,return=representation');
      const row = (Array.isArray(rows) ? rows[0] : rows) as ToolLicense;
      await insertAdminLog(cfg, licenseKey, hwid, 'admin_create', `Tạo key ${plan.plan_key}${plan.expires_at ? ', hạn ' + plan.expire_date_str : ', vĩnh viễn'} (web)`);
      return { row: row || (record as unknown as ToolLicense), expire_date_str: plan.expire_date_str };
    },

    updateLicense: async (cfg: ToolConfig, licenseKey: string, updates: Partial<ToolLicense>) => {
      const t = toolTables(cfg);
      const clean = pickFields(updates as Record<string, unknown>, LICENSE_EDIT_FIELDS);
      clean.updated_at = new Date().toISOString();
      const rows = await sbRequest(cfg, 'PATCH', `/${t.licenses}?license_key=eq.${esc(licenseKey)}`, clean, 'return=representation');
      const row = (Array.isArray(rows) ? rows[0] : rows) as ToolLicense;
      await insertAdminLog(cfg, licenseKey, String((row && row.hwid) || ''), 'admin_update', 'Sửa key (web)');
      return { row };
    },

    setLicenseStatus: async (cfg: ToolConfig, licenseKey: string, status: 'active' | 'paused' | 'revoked') => {
      const t = toolTables(cfg);
      const rows = await sbRequest(cfg, 'PATCH', `/${t.licenses}?license_key=eq.${esc(licenseKey)}`, { status, updated_at: new Date().toISOString() }, 'return=representation');
      const row = (Array.isArray(rows) ? rows[0] : rows) as ToolLicense;
      await insertAdminLog(cfg, licenseKey, String((row && row.hwid) || ''), 'admin_update', `Đổi trạng thái key thành ${status} (web)`);
      return { row };
    },

    resetHwid: async (cfg: ToolConfig, licenseKey: string) => {
      const t = toolTables(cfg);
      const rows = await sbRequest(cfg, 'PATCH', `/${t.licenses}?license_key=eq.${esc(licenseKey)}`, { hwid: 'AUTO', updated_at: new Date().toISOString() }, 'return=representation');
      const row = (Array.isArray(rows) ? rows[0] : rows) as ToolLicense;
      await insertAdminLog(cfg, licenseKey, 'AUTO', 'admin_update', 'Reset mã máy về AUTO (web)');
      return { row };
    },

    extendLicense: async (cfg: ToolConfig, licenseKey: string, addDays: number, lifetime = false) => {
      const t = toolTables(cfg);
      const rows = await sbRequest(cfg, 'GET', `/${t.licenses}?license_key=eq.${esc(licenseKey)}&select=*&limit=1`);
      const cur = (Array.isArray(rows) ? rows[0] : rows) as ToolLicense | undefined;
      if (!cur) throw new SbError(404, 'Không tìm thấy key.');
      let expiresAt: string | null;
      let label: string;
      if (lifetime) {
        expiresAt = null;
        label = 'Pro vĩnh viễn';
      } else {
        if (addDays <= 0) throw new SbError(400, 'Số ngày gia hạn không hợp lệ.');
        const baseTs = cur.expires_at ? new Date(cur.expires_at).getTime() : Date.now();
        const startTs = Math.max(baseTs, Date.now());
        const expire = new Date(startTs + addDays * 86400 * 1000);
        expiresAt = toIsoNoMs(expire);
        const expStr = fmtDateVN(expire);
        label = `Gia hạn vào ${expStr}`;
      }
      const upd = await sbRequest(cfg, 'PATCH', `/${t.licenses}?license_key=eq.${esc(licenseKey)}`, { expires_at: expiresAt, display_label: label, status: 'active', updated_at: new Date().toISOString() }, 'return=representation');
      const row = (Array.isArray(upd) ? upd[0] : upd) as ToolLicense;
      await insertAdminLog(cfg, licenseKey, String(cur.hwid || ''), 'admin_update', `Gia hạn key ${lifetime ? 'vĩnh viễn' : '+' + addDays + ' ngày'} (web)`);
      return { row };
    },

    deleteLicense: async (cfg: ToolConfig, licenseKey: string) => {
      const t = toolTables(cfg);
      await sbRequest(cfg, 'DELETE', `/${t.licenses}?license_key=eq.${esc(licenseKey)}`);
      return { ok: true };
    },

    listUsers: async (cfg: ToolConfig, search = '', limit = 250) => {
      const t = toolTables(cfg);
      const params = ['select=*', 'order=created_at.desc', `limit=${Math.min(Math.max(limit || 250, 1), 500)}`];
      const q = search.trim();
      if (q) {
        const enc = esc(`*${q}*`);
        params.push(`or=(full_name.ilike.${enc},contact.ilike.${enc},email.ilike.${enc},notes.ilike.${enc})`);
      }
      const rows = (await sbRequest(cfg, 'GET', `/${t.users}?${params.join('&')}`)) || [];
      return { rows: rows as ToolUser[] };
    },

    createUser: async (cfg: ToolConfig, form: { full_name: string; contact: string; email: string; notes: string }) => {
      const t = toolTables(cfg);
      const record = {
        full_name: form.full_name.trim(),
        contact: form.contact.trim(),
        email: form.email.trim() || null,
        status: 'active',
        notes: form.notes.trim(),
      };
      if (!record.full_name || !record.contact) throw new SbError(400, 'Nhập đủ tên khách và liên hệ.');
      const rows = await sbRequest(cfg, 'POST', `/${t.users}`, record, 'return=representation');
      return { row: (Array.isArray(rows) ? rows[0] : rows) as ToolUser };
    },

    updateUser: async (cfg: ToolConfig, id: string, updates: Partial<ToolUser>) => {
      const t = toolTables(cfg);
      const clean = pickFields(updates as Record<string, unknown>, USER_EDIT_FIELDS);
      clean.updated_at = new Date().toISOString();
      const rows = await sbRequest(cfg, 'PATCH', `/${t.users}?id=eq.${esc(id)}`, clean, 'return=representation');
      return { row: (Array.isArray(rows) ? rows[0] : rows) as ToolUser };
    },

    deleteUser: async (cfg: ToolConfig, id: string) => {
      const t = toolTables(cfg);
      await sbRequest(cfg, 'DELETE', `/${t.users}?id=eq.${esc(id)}`);
      return { ok: true };
    },

    listLogs: async (cfg: ToolConfig, licenseKey = '', limit = 200) => {
      const t = toolTables(cfg);
      const params = ['select=*', 'order=created_at.desc', `limit=${Math.min(Math.max(limit || 200, 1), 500)}`];
      const k = licenseKey.trim();
      if (k) params.push(`license_key=eq.${esc(k)}`);
      const rows = (await sbRequest(cfg, 'GET', `/${t.logs}?${params.join('&')}`)) || [];
      return { rows: rows as ToolLog[] };
    },

    // --- Pool tài khoản CapCut Pro (chỉ select cột hiển thị, không kéo cookie/token thô về trình duyệt) ---
    listPoolAccounts: async (cfg: ToolConfig) => {
      const cols = 'id,label,tt_target_idc,enabled,cooldown_until,ok_count,fail_count,last_error,last_used_at,created_at';
      const rows = (await sbRequest(cfg, 'GET', `/capcut_pool_accounts?select=${cols}&order=created_at.asc`)) || [];
      return { rows: rows as ToolPoolAccount[] };
    },

    addPoolAccountsBulk: async (cfg: ToolConfig, rawText: string) => {
      const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
      const records: Record<string, unknown>[] = [];
      for (const s of lines) {
        let sessionid = '';
        let ttToken = '';
        let csrf = '';
        let idc = 'sg1';
        let label = '';
        let cookieRaw = '';
        if (s.includes('sessionid=') && !s.includes('|')) {
          cookieRaw = s;
          const m = s.match(/sessionid=([^;\s]+)/);
          sessionid = m ? m[1] : '';
        } else {
          const parts = s.split('|').map((p) => p.trim());
          sessionid = parts[0] || '';
          ttToken = parts[1] || '';
          idc = parts[2] || 'sg1';
          label = parts[3] || '';
          csrf = parts[4] || '';
        }
        if (!sessionid && !ttToken && !cookieRaw) continue;
        const fallbackTag = (sessionid || randomKeyPart()).slice(0, 6);
        records.push({
          label: label || `pro_${fallbackTag}`,
          sessionid,
          x_tt_token: ttToken,
          csrf_token: csrf,
          cookie_raw: cookieRaw,
          tt_target_idc: idc,
          enabled: true,
        });
      }
      if (records.length === 0) {
        throw new SbError(400, 'Chưa có dòng tài khoản hợp lệ. Định dạng: sessionid|x-tt-token|sg1|ten_acc hoặc dán nguyên chuỗi sessionid=...');
      }
      const inserted = await sbRequest(
        cfg,
        'POST',
        '/capcut_pool_accounts?on_conflict=sessionid,x_tt_token,cookie_raw',
        records,
        'resolution=ignore-duplicates,return=representation',
      );
      const added = Array.isArray(inserted) ? inserted.length : 0;
      return { added, totalParsed: records.length };
    },

    togglePoolAccount: async (cfg: ToolConfig, id: string, nextEnabled: boolean) => {
      const patch: Record<string, unknown> = { enabled: nextEnabled };
      if (nextEnabled) patch.cooldown_until = '1970-01-01T00:00:00Z';
      await sbRequest(cfg, 'PATCH', `/capcut_pool_accounts?id=eq.${esc(id)}`, patch, 'return=minimal');
      return { ok: true };
    },

    resetPoolCooldowns: async (cfg: ToolConfig) => {
      await sbRequest(
        cfg,
        'PATCH',
        '/capcut_pool_accounts?id=not.is.null',
        { cooldown_until: '1970-01-01T00:00:00Z', last_error: '' },
        'return=minimal',
      );
      return { ok: true };
    },

    deletePoolAccount: async (cfg: ToolConfig, id: string) => {
      await sbRequest(cfg, 'DELETE', `/capcut_pool_accounts?id=eq.${esc(id)}`);
      return { ok: true };
    },
  };
}

// Hiển thị ngày hết hạn: null = vĩnh viễn, còn lại dạng DD/MM/YYYY.
export function fmtExpire(expiresAt?: string | null): string {
  if (!expiresAt) return 'Vĩnh viễn';
  const d = new Date(expiresAt);
  if (isNaN(d.getTime())) return expiresAt;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

// Ngày giờ dạng DD/MM/YYYY HH:mm (giờ địa phương) cho bảng log.
export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()} ${hh}:${mi}`;
}

// Nhãn trạng thái key (màu + chữ tiếng Việt).
export function licenseStatusMeta(status: string): { text: string; cls: string } {
  switch (status) {
    case 'active':
      return { text: 'Đang dùng', cls: 'bg-green-100 text-green-700' };
    case 'paused':
      return { text: 'Tạm dừng', cls: 'bg-yellow-100 text-yellow-700' };
    case 'revoked':
      return { text: 'Đã thu hồi', cls: 'bg-red-100 text-red-700' };
    case 'expired':
      return { text: 'Hết hạn', cls: 'bg-gray-200 text-gray-600' };
    default:
      return { text: status, cls: 'bg-gray-100 text-gray-600' };
  }
}
