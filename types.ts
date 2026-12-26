export type UserRole = 'admin' | 'ctv' | 'user' | 'subadmin';

export interface User {
  id: string;
  username: string;
  role: UserRole;
  created_at: string;
  // Admin phụ (subadmin): mã link shop riêng, tên shop, id của
  // admin chính đã tạo ra tài khoản này. Admin chính không có
  // 3 field này. Mã link KHÔNG nên trùng username.
  shop_slug?: string | null;
  shop_name?: string | null;
  created_by?: string | null;
  // THÔNG BÁO ĐƠN HÀNG của shop phụ, chỉ admin chính đặt ở tab
  // Admin phụ. Cố tình lưu ở đây (document users) chứ KHÔNG lưu
  // ở shop_settings: nút Lưu ở tab Admin phụ từng ghi shop_settings
  // thì bị Firestore báo "Missing or insufficient permissions",
  // trong khi ghi users thì chạy được từ trước tới giờ, nên dời
  // 2 field này sang users là khỏi cần sửa Rules.
  // - notify_email: Gmail chỉ nhận đơn của RIÊNG shop này.
  //   Để trống = không gửi Gmail cho phụ.
  // - telegram_enabled: mặc định tắt. Bật = đơn shop này gửi lên
  //   luồng Telegram chung (1 bot + 1 chat của admin chính).
  notify_email?: string;
  telegram_enabled?: boolean;
}

export interface ProductVariant {
  form: string;
  price_public: number;
  price_ctv: number;
  price_ctvtime?: number; // Giá riêng cho CTV ctvtime (nếu không có thì dùng price_ctv)
  price_ctv_sub?: number; // Giá CTV riêng của shop phụ cho biến thể này (do admin phụ đặt cho CTV của shop mình; CTV chính không thấy giá này)
}

export interface Product {
  id: string;
  name: string;
  image_url: string;
  form: string; // Hình thức mặc định
  package: string; // Gói
  price_public: number; // Giá mặc định
  price_ctv: number; // Giá CTV chung (luồng của chính: CTV chính thấy giá này ở cả shop chính lẫn shop phụ)
  price_ctvtime?: number; // Giá riêng cho CTV ctvtime (nếu không có thì dùng price_ctv)
  price_ctv_sub?: number; // Giá CTV riêng của shop phụ (luồng của phụ: chỉ CTV của shop phụ đó thấy; admin phụ đặt trong form sửa sản phẩm, admin chính không bao giờ ghi đè)
  variants?: ProductVariant[]; // Các lựa chọn hình thức khác
  discount_percent?: number; // Phần trăm giảm giá
  is_hot?: boolean; // Sản phẩm hot
  sort_order?: number; // Thứ tự sắp xếp
  in_stock?: boolean; // Tình trạng còn hàng (mặc định true nếu không có)
  is_hidden?: boolean; // true = ẩn khỏi trang khách (admin vẫn thấy và vẫn sửa được)
  notes: string;
  category: string;
  created_at?: string;
  // Mã shop sở hữu sản phẩm. Không có / null = shop của admin
  // chính. Có mã = sản phẩm của riêng shop phụ đó, sửa/xóa ở
  // shop đó không động tới shop chính hay shop phụ khác.
  shop_slug?: string | null;
}

export interface AppState {
  currentUser: User | null;
}

export interface PaymentMethod {
  id: string;
  name: string;
  icon_url: string;
  desc: string;
  account_name: string;
  account_no: string;
  bank_name: string; // e.g., 'ACB', 'MoMo', 'ZaloPay'
  custom_qr_url?: string; // Ảnh QR tùy chỉnh (dùng cho MoMo, ZaloPay thay vì VietQR tự động)
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  desc: string;
  color: string;
  sort_order: number;
  // Danh mục đang ẩn thì khách không thấy ở trang chủ (cả thẻ
  // danh mục lẫn khung sản phẩm); admin xem để kiểm tra vẫn thấy.
  is_hidden?: boolean;
}

export interface AppSettings {
  id: number;
  ctv_page_content: string;
  payment_methods: PaymentMethod[];
  categories?: Category[];
}

export interface Order {
  id: string;
  product_id: string;
  product_name: string;
  variant_form: string;
  quantity: number;
  total_price: number;
  full_name: string;
  contact: string;
  email: string;
  notes: string;
  payment_method: string;
  account_info?: string;
  status: 'pending' | 'completed' | 'cancelled';
  created_at: string;
  // Mã shop mà đơn này mua từ đó. Không có / null = shop chính.
  // Dùng để admin phụ chỉ thấy đơn của shop mình.
  shop_slug?: string | null;
  // NỘI DUNG GIAO HÀNG do admin nhập tay (tài khoản + mật khẩu
  // giao cho khách) và thời điểm gửi email giao hàng cho khách.
  // Chỉ có khi admin đã bấm "Gửi email giao hàng" ở tab Đơn hàng;
  // chưa gửi thì khách không nhận được email nào cả. Admin phụ
  // cũng dùng 2 field này cho đơn của shop mình (tab Đơn hàng
  // của phụ đã lọc sẵn chỉ còn đơn của shop đó).
  delivery_info?: string;
  delivery_email_sent_at?: string;
}

// ---------------------------------------------------------------------------
// Trang quản lý Tool (/tool) — quản lý key/user/log cho 2 tool:
// CapCut Pro 9.9.0 (schema Supabase `capcut`) và GPM Login / AdsPower
// (schema Supabase `gpm`). Cấu trúc bảng 2 bên giống hệt nhau, chỉ
// khác tên bảng + GPM có thêm app_scope (all/gpm302/gpm517/adspower).
// Dữ liệu đi qua Vercel Function /api/tool (giữ service_role key ở
// phía server), frontend không bao giờ gọi thẳng Supabase.
// ---------------------------------------------------------------------------

export type ToolKind = 'capcut' | 'gpm';

// Gói hạn — khớp PLAN_DEFINITIONS trong code Python gốc của 2 tool.
export const TOOL_PLANS = [
  { key: 'lifetime', title: 'Vĩnh viễn', days: 0 },
  { key: '1m', title: '1 Tháng', days: 30 },
  { key: '3m', title: '3 Tháng', days: 90 },
  { key: '6m', title: '6 Tháng', days: 180 },
  { key: '1y', title: '1 Năm', days: 365 },
  { key: '2y', title: '2 Năm', days: 730 },
  { key: '3y', title: '3 Năm', days: 1095 },
  { key: '5y', title: '5 Năm', days: 1825 },
  { key: 'custom', title: 'Tùy chỉnh ngày', days: -1 },
];

export const TOOL_PLAN_DAYS: Record<string, number> = {
  lifetime: 0,
  '1m': 30,
  '3m': 90,
  '6m': 180,
  '1y': 365,
  '2y': 730,
  '3y': 1095,
  '5y': 1825,
};

export const TOOL_PLAN_LABELS: Record<string, string> = {
  lifetime: 'Pro vĩnh viễn',
  '1m': 'Pro 1 tháng',
  '3m': 'Pro 3 tháng',
  '6m': 'Pro 6 tháng',
  '1y': 'Pro 1 năm',
  '2y': 'Pro 2 năm',
  '3y': 'Pro 3 năm',
  '5y': 'Pro 5 năm',
  custom: 'Pro bản quyền',
};

export type LicenseStatus = 'active' | 'paused' | 'revoked' | 'expired';

export interface ToolLicense {
  id?: string;
  license_key: string;
  hwid: string;
  // Chỉ tool GPM mới có: all = dùng chung cả 3 app, còn lại là
  // app riêng (gpm302 / gpm517 / adspower).
  app_scope?: string;
  customer_name?: string;
  customer_contact?: string;
  plan_key?: string;
  duration_days?: number;
  display_label?: string;
  status: LicenseStatus;
  expires_at?: string | null;
  activated_at?: string | null;
  last_seen_at?: string | null;
  last_pc_name?: string;
  last_os_user?: string;
  activation_count?: number;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ToolUser {
  id: string;
  full_name: string;
  contact: string;
  email?: string | null;
  status: 'active' | 'blocked';
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ToolLog {
  id: number;
  license_key: string;
  hwid?: string;
  pc_name?: string;
  os_user?: string;
  event_type: string;
  detail?: string;
  created_at?: string;
}

export interface ToolPoolAccount {
  id: string;
  label: string;
  tt_target_idc: string;
  enabled: boolean;
  cooldown_until?: string | null;
  ok_count: number;
  fail_count: number;
  last_error?: string;
  last_used_at?: string | null;
  created_at?: string;
}
