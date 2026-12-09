// utils/toolConfig.ts — Danh sách các tool quản lý ở /tool và cấu
// hình Supabase của từng tool.
//
// Cấu hình được ĐỒNG BỘ QUA DATABASE (Firestore, doc app_settings/1,
// field tool_configs) để máy nào đăng nhập admin chính (dinhtom)
// cũng dùng được, khỏi nhập lại. localStorage chỉ còn là bộ nhớ đệm
// trên từng máy (mở /tool không mạng vẫn thấy cấu hình đã lưu).
// Mỗi lần lưu đều ghi kèm thời gian (updatedAt) để 2 máy không ghi
// đè lẫn nhau: bên nào mới hơn thì thắng, bên cũ tải về.
//
// LƯU Ý BẢO MẬT (user đã chốt 09/12, không nhắc lại): database của
// web hiện đọc công khai được, nên Service Role Key lưu ở đây thì ai
// cũng đọc được — không chỉ người đăng nhập dinhtom. Key KHÔNG nằm
// trong code web (repo public) và không cần env vars Vercel.
//
// Thêm tool mới: tool đó phải có cùng dạng database với 2 tool này
// (1 schema Supabase với 3 bảng <schema>_users, <schema>_licenses,
// <schema>_activation_logs) thì trang quản lý mới dùng chung được.
// Tool dùng database khác dạng thì phải làm trang riêng.

import { db } from '../firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';

export interface ToolScope {
  // 1 app con trong tool (vd GPM có 3 app con). value là mã lưu ở
  // cột app_scope, label là tên hiện trên tab, prefix là tiền tố
  // key của app đó (vd ADS cho AdsPower).
  value: string;
  label: string;
  prefix: string;
}

export interface ToolConfig {
  id: string;
  name: string;
  desc: string;
  icon: string;
  supabaseUrl: string;
  anonKey: string;
  serviceKey: string;
  schema: string;
  keyPrefix: string;
  scopes?: ToolScope[];
}

const STORAGE_KEY = 'shoptimeless_tool_configs_v1';
// Thời gian lưu gần nhất của cấu hình trên máy này (millis).
const TS_KEY = 'shoptimeless_tool_configs_v1_updated_at';
// Field chứa cấu hình tool trong doc app_settings/1 (Firestore).
// Dùng chung doc cài đặt của shop vì collection mới bị Rules khóa
// mặc định, còn doc này web đã đọc/ghi được sẵn.
const CLOUD_FIELD = 'tool_configs';

// 2 tool đã có sẵn: chỉ điền sẵn tên/schema/tiền tố, KHÔNG điền
// sẵn URL/key — admin nhập 1 lần ở tab Cấu hình của từng tool.
const SEED: ToolConfig[] = [
  {
    id: 'capcut',
    name: 'CapCut Pro 9.9.0',
    desc: 'Key bản quyền CapCut Pro',
    icon: '🎬',
    supabaseUrl: '',
    anonKey: '',
    serviceKey: '',
    schema: 'capcut',
    keyPrefix: 'NHC',
  },
  {
    id: 'gpm',
    name: 'GPM Login / AdsPower',
    desc: 'Key cho GPM 3.0.2, GPM Global 5.1.7, AdsPower',
    icon: '🌐',
    supabaseUrl: '',
    anonKey: '',
    serviceKey: '',
    schema: 'gpm',
    keyPrefix: 'GPM',
    scopes: [
      { value: 'all', label: 'Dùng chung tất cả app', prefix: 'GPM' },
      { value: 'gpm517', label: 'GPM Global 5.1.7', prefix: 'GPM' },
      { value: 'adspower', label: 'AdsPower Global', prefix: 'ADS' },
      { value: 'gpm302', label: 'GPM 3.0.2', prefix: 'GPM' },
    ],
  },
];

function isValidConfig(c: any): c is ToolConfig {
  return (
    c &&
    typeof c.id === 'string' && c.id.length > 0 &&
    typeof c.name === 'string' && c.name.length > 0 &&
    typeof c.schema === 'string' && c.schema.length > 0 &&
    typeof c.keyPrefix === 'string' && c.keyPrefix.length > 0
  );
}

export function loadToolConfigs(): ToolConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED.map((s) => ({ ...s, scopes: s.scopes ? s.scopes.map((x) => ({ ...x })) : undefined }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SEED.map((s) => ({ ...s }));
    const list = parsed.filter(isValidConfig);
    if (list.length > 0) {
      // Migrate 1 lần: tool GPM lưu từ trước có thứ tự tab cũ
      // [all, gpm302, gpm517, adspower] → đổi thành [all, gpm517,
      // adspower, gpm302] (5.1.7 + AdsPower lên đầu, 3.0.2 xuống
      // cuối vì ít dùng). Chỉ chạy khi đúng thứ tự cũ, nên lần
      // sau hay khi admin tự sửa thứ tự ở tab Cấu hình đều không
      // bị đổi lại. URL/key đã nhập được giữ nguyên.
      const OLD_GPM_ORDER = ['all', 'gpm302', 'gpm517', 'adspower'];
      const NEW_GPM_ORDER = ['all', 'gpm517', 'adspower', 'gpm302'];
      let migrated = false;
      for (const cfg of list) {
        if (cfg.id !== 'gpm' || !cfg.scopes) continue;
        const values = cfg.scopes.map((s) => s.value);
        if (values.length === OLD_GPM_ORDER.length && OLD_GPM_ORDER.every((v, i) => values[i] === v)) {
          const byValue = new Map(cfg.scopes.map((s) => [s.value, s]));
          cfg.scopes = NEW_GPM_ORDER.map((v) => byValue.get(v)!).filter(Boolean);
          migrated = true;
        }
      }
      if (migrated) saveToolConfigs(list);
      return list;
    }
    return SEED.map((s) => ({ ...s }));
  } catch {
    return SEED.map((s) => ({ ...s }));
  }
}

export function saveToolConfigs(list: ToolConfig[], updatedAt: number = Date.now()): number {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    localStorage.setItem(TS_KEY, String(updatedAt));
  } catch {
    // Bộ nhớ trình duyệt đầy hoặc bị chặn thì lần sau nhập lại.
  }
  return updatedAt;
}

// Thời gian lưu gần nhất trên máy này (0 = chưa từng lưu).
export function loadToolConfigsUpdatedAt(): number {
  try {
    const raw = localStorage.getItem(TS_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

// Firestore không nhận giá trị undefined nên phải lược bỏ field
// scopes khi tool không có app con, và ép các chuỗi về ''.
function toCloudConfig(c: ToolConfig): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: c.id,
    name: c.name,
    desc: c.desc || '',
    icon: c.icon || '',
    supabaseUrl: c.supabaseUrl || '',
    anonKey: c.anonKey || '',
    serviceKey: c.serviceKey || '',
    schema: c.schema,
    keyPrefix: c.keyPrefix,
  };
  if (c.scopes && c.scopes.length > 0) {
    out.scopes = c.scopes.map((s) => ({ value: s.value, label: s.label, prefix: s.prefix }));
  }
  return out;
}

function fromCloudConfig(raw: any): ToolConfig | null {
  if (!isValidConfig(raw)) return null;
  const scopes = Array.isArray(raw.scopes)
    ? raw.scopes
        .filter((s: any) => s && typeof s.value === 'string' && typeof s.label === 'string')
        .map((s: any) => ({ value: s.value, label: s.label, prefix: typeof s.prefix === 'string' ? s.prefix : raw.keyPrefix }))
    : undefined;
  return {
    id: raw.id,
    name: raw.name,
    desc: typeof raw.desc === 'string' ? raw.desc : '',
    icon: typeof raw.icon === 'string' ? raw.icon : '',
    supabaseUrl: typeof raw.supabaseUrl === 'string' ? raw.supabaseUrl : '',
    anonKey: typeof raw.anonKey === 'string' ? raw.anonKey : '',
    serviceKey: typeof raw.serviceKey === 'string' ? raw.serviceKey : '',
    schema: raw.schema,
    keyPrefix: raw.keyPrefix,
    scopes: scopes && scopes.length > 0 ? scopes : undefined,
  };
}

// Đọc cấu hình tool trên database. Trả về null khi chưa từng đồng
// bộ (field chưa có) hoặc không đọc được (mất mạng, Rules chặn).
export async function loadToolConfigsFromCloud(): Promise<{ list: ToolConfig[]; updatedAt: number } | null> {
  try {
    const snap = await getDoc(doc(db, 'app_settings', '1'));
    if (!snap.exists()) return null;
    const raw = snap.data()?.[CLOUD_FIELD];
    if (raw == null) return null;
    // Dạng cũ (nếu có): field là mảng trực tiếp.
    if (Array.isArray(raw)) {
      const list = raw.map(fromCloudConfig).filter((c: ToolConfig | null): c is ToolConfig => c !== null);
      return { list, updatedAt: 0 };
    }
    if (typeof raw !== 'object') return null;
    const list = Array.isArray(raw.configs)
      ? raw.configs.map(fromCloudConfig).filter((c: ToolConfig | null): c is ToolConfig => c !== null)
      : [];
    const updatedAt = typeof raw.updatedAt === 'number' ? raw.updatedAt : 0;
    return { list, updatedAt };
  } catch {
    return null;
  }
}

// Đẩy cấu hình lên database (merge chỉ field tool_configs, không
// động tới các cài đặt khác trong doc). Trả về false khi ghi lỗi.
// (Deploy 09/12: commit truoc khong kich hoat tren Vercel nen day
// lai de kich hoat deploy moi.)
export async function saveToolConfigsToCloud(list: ToolConfig[], updatedAt: number): Promise<boolean> {
  try {
    await setDoc(
      doc(db, 'app_settings', '1'),
      { [CLOUD_FIELD]: { configs: list.map(toCloudConfig), updatedAt } },
      { merge: true },
    );
    return true;
  } catch (err) {
    console.error('Sync tool configs to cloud failed:', err);
    return false;
  }
}

// Tool đã nhập đủ URL + service key thì mới gọi được database.
export function isToolConfigured(cfg: ToolConfig): boolean {
  return cfg.supabaseUrl.trim().length > 0 && cfg.serviceKey.trim().length > 0;
}

// Tên 3 bảng của tool: <schema>_users, <schema>_licenses,
// <schema>_activation_logs (đúng dạng của cả 2 tool hiện có).
export function toolTables(cfg: ToolConfig): { users: string; licenses: string; logs: string } {
  const p = cfg.schema.trim();
  return { users: `${p}_users`, licenses: `${p}_licenses`, logs: `${p}_activation_logs` };
}

// Nhãn hiển thị của 1 phạm vi (app con). Tool không có scopes thì
// trả về tên tool.
export function scopeLabel(cfg: ToolConfig, scope?: string): string {
  if (!cfg.scopes || cfg.scopes.length === 0) return cfg.name;
  const found = cfg.scopes.find((s) => s.value === scope);
  return found ? found.label : scope || '—';
}

// Tiền tố key của 1 phạm vi (vd ADS cho AdsPower, GPM cho còn lại).
export function scopePrefix(cfg: ToolConfig, scope?: string): string {
  if (!cfg.scopes || cfg.scopes.length === 0) return cfg.keyPrefix;
  const found = cfg.scopes.find((s) => s.value === scope);
  return found ? found.prefix : cfg.keyPrefix;
}

// Các tab app con để hiện trên trang quản lý: bỏ scope 'all' ra
// khỏi tab (nó là lựa chọn "dùng chung", không phải 1 app riêng).
export function appScopeTabs(cfg: ToolConfig): ToolScope[] {
  if (!cfg.scopes || cfg.scopes.length === 0) return [];
  return cfg.scopes.filter((s) => s.value !== 'all');
}

// Nhập scopes từ textarea: mỗi dòng "mã | Tên hiển thị | Tiền tố".
// Dòng đầu tiên nên là "all | Dùng chung tất cả app | <prefix>".
export function parseScopesText(text: string, fallbackPrefix: string): ToolScope[] {
  const out: ToolScope[] = [];
  for (const line of text.split('\n')) {
    const parts = line.split('|').map((s) => s.trim()).filter((s) => s.length > 0);
    if (parts.length < 2) continue;
    out.push({ value: parts[0], label: parts[1], prefix: parts[2] || fallbackPrefix });
  }
  return out;
}

export function scopesToText(scopes?: ToolScope[]): string {
  if (!scopes || scopes.length === 0) return '';
  return scopes.map((s) => `${s.value} | ${s.label} | ${s.prefix}`).join('\n');
}

export function slugifyId(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return base || `tool-${Date.now()}`;
}
