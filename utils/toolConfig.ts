// utils/toolConfig.ts — Danh sách các tool quản lý ở /tool và cấu
// hình Supabase của từng tool.
//
// Vì sao cấu hình nằm ở trình duyệt của admin (localStorage) chứ
// không nằm trong code hay trên server:
// - Y hệt tool PC: file admin_config.json nằm trên máy admin, ai
//   giữ file đó mới dùng được tool. Trên web, "máy admin" chính là
//   trình duyệt admin đang dùng — nhập key 1 lần ở tab Cấu hình là
//   xong, qua máy khác thì nhập lại.
// - Key service_role KHÔNG được nhúng vào code web (repo public,
//   ai cũng đọc được file JS) và cũng không cần thêm env vars trên
//   Vercel nữa. Nó chỉ nằm trong localStorage của trình duyệt admin
//   và đi thẳng từ trình duyệt đó sang Supabase, không qua server
//   trung gian, không hiện trên trình duyệt của khách.
// - Tool nào chưa nhập đủ URL + service key thì hiện "Chưa cấu hình"
//   và không gọi gì cả.
//
// Thêm tool mới: tool đó phải có cùng dạng database với 2 tool này
// (1 schema Supabase với 3 bảng <schema>_users, <schema>_licenses,
// <schema>_activation_logs) thì trang quản lý mới dùng chung được.
// Tool dùng database khác dạng thì phải làm trang riêng.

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

export function saveToolConfigs(list: ToolConfig[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Bộ nhớ trình duyệt đầy hoặc bị chặn thì lần sau nhập lại.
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
