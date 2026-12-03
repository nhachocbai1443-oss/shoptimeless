// api/tool.ts — Vercel Function: cầu nối giữa trang /tool và Supabase.
//
// VÌ SAO PHẢI CÓ FILE NÀY (đừng xóa):
// Supabase chặn key bí mật (service_role / sb_secret_*) khi gọi
// TRỰC TIẾP TỪ TRÌNH DUYỆT — trình duyệt gửi kèm Origin nên cổng
// của Supabase nhận ra và trả 401 "Forbidden use of secret API key
// in browser", dù key nhập đúng (tool PC gọi được vì nó không phải
// trình duyệt, không gửi Origin). Vì vậy trang web KHÔNG gọi thẳng
// Supabase nữa, mà gọi function này (chạy phía server Vercel, không
// phải trình duyệt nên Supabase chấp nhận), function chuyển tiếp
// request sang Supabase và trả kết quả về.
//
// Cách vận hành:
// - Frontend gửi kèm cấu hình của tool (URL + service key + schema)
//   trong MỖI request. Cấu hình đó chỉ nằm trong localStorage của
//   trình duyệt admin (nhập ở tab Cấu hình), function không lưu,
//   không ghi log key, không đọc key từ đâu khác.
// - Function chỉ chuyển tiếp sang host *.supabase.co (chặn proxy
//   sang host khác), và chỉ nhận request có header x-tool-admin
//   trùng username admin chính. Header này không phải bí mật —
//   quyền thật nằm ở service key mà chỉ admin mới có.
// - Key sb_secret_* chỉ cần header apikey; key JWT cũ (eyJ...)
//   thì gửi thêm Authorization Bearer, y hệt code Python gốc.
const getEnv = (name: string): string | undefined =>
  (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name];

const ADMIN_USER = getEnv('TOOL_ADMIN_USER') || 'dinhtom';

type JsonRecord = Record<string, unknown>;

function json(status: number, obj: JsonRecord, res: any): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(obj));
}

function parseBody(req: any): JsonRecord {
  const b = req.body;
  if (!b) return {};
  if (typeof b === 'string') {
    try {
      const parsed = JSON.parse(b);
      return parsed && typeof parsed === 'object' ? (parsed as JsonRecord) : {};
    } catch {
      return {};
    }
  }
  return b as JsonRecord;
}

export default async function handler(req: any, res: any): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    json(405, { ok: false, error: 'Chỉ hỗ trợ POST.' }, res);
    return;
  }

  // Chỉ admin chính của shop mới được dùng cầu nối này.
  const adminHeader = String(req.headers['x-tool-admin'] || '').toLowerCase();
  if (!adminHeader || adminHeader !== ADMIN_USER.toLowerCase()) {
    json(403, { ok: false, error: 'Không có quyền quản lý Tool.' }, res);
    return;
  }

  const body = parseBody(req);
  const url = String(body.url || '');
  const serviceKey = String(body.service_key || '');
  const schema = String(body.schema || '');
  const method = String(body.method || 'GET').toUpperCase();
  const path = String(body.path || '');

  if (!url || !serviceKey || !schema) {
    json(400, { ok: false, error: 'Thiếu URL, key hoặc schema của tool. Bạn mở tab Cấu hình nhập đủ rồi lưu lại.' }, res);
    return;
  }

  let host = '';
  try {
    host = new URL(url).host;
  } catch {
    json(400, { ok: false, error: 'Supabase URL không hợp lệ.' }, res);
    return;
  }
  // Chỉ chuyển tiếp sang Supabase, không proxy sang host khác.
  if (!host.endsWith('.supabase.co')) {
    json(400, { ok: false, error: 'Chỉ hỗ trợ Supabase URL (*.supabase.co).' }, res);
    return;
  }
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(method)) {
    json(400, { ok: false, error: 'Phương thức không hỗ trợ.' }, res);
    return;
  }
  if (!path.startsWith('/') || path.includes('..')) {
    json(400, { ok: false, error: 'Đường dẫn Supabase không hợp lệ.' }, res);
    return;
  }

  const target = `${url.replace(/\/$/, '')}/rest/v1${path}`;
  const headers: Record<string, string> = {
    apikey: serviceKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (method === 'GET') {
    headers['Accept-Profile'] = schema;
  } else {
    headers['Content-Profile'] = schema;
    headers['Accept-Profile'] = schema;
  }
  if (serviceKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  if (typeof body.prefer === 'string' && body.prefer) {
    headers.Prefer = body.prefer;
  }

  let sbRes: Response;
  try {
    sbRes = await fetch(target, {
      method,
      headers,
      body: method === 'GET' || body.body === undefined ? undefined : JSON.stringify(body.body),
    });
  } catch {
    json(502, { ok: false, error: 'Không kết nối được tới Supabase. Bạn kiểm tra lại URL trong tab Cấu hình.' }, res);
    return;
  }

  const text = await sbRes.text();
  if (!sbRes.ok) {
    let msg = text;
    try {
      const parsed = JSON.parse(text);
      msg = parsed.message || parsed.hint || parsed.error_description || text;
    } catch {
      // Giữ nguyên text lỗi.
    }
    json(sbRes.status, { ok: false, error: `Supabase HTTP ${sbRes.status}: ${msg}` }, res);
    return;
  }
  if (!text.trim()) {
    json(200, { ok: true, data: null }, res);
    return;
  }
  try {
    json(200, { ok: true, data: JSON.parse(text) }, res);
  } catch {
    json(200, { ok: true, data: text }, res);
  }
}
