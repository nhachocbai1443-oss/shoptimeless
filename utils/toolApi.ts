// utils/toolApi.ts — gọi Vercel Function /api/tool để quản lý
// key/user/log của 2 tool (CapCut + GPM). Mọi thao tác đều đi qua
// function phía server (giữ service_role key), kèm username admin
// đang đăng nhập để function kiểm tra quyền.

import { ToolKind, ToolLicense, ToolLog, ToolUser } from '../types';

async function toolCall<T>(adminUsername: string, tool: ToolKind, action: string, params: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch('/api/tool', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-tool-admin': adminUsername,
    },
    body: JSON.stringify({ tool, action, ...params }),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    throw new Error(`Không gọi được máy chủ quản lý tool (${res.status}).`);
  }
  if (!res.ok || !data || data.ok !== true) {
    throw new Error((data && data.error) || `Lỗi máy chủ (${res.status}).`);
  }
  return data as T;
}

export const toolApi = {
  ping: (admin: string, tool: ToolKind) => toolCall<{ ok: boolean }>(admin, tool, 'ping'),

  listLicenses: (admin: string, tool: ToolKind, search = '', status = 'all', limit = 250) =>
    toolCall<{ rows: ToolLicense[] }>(admin, tool, 'listLicenses', { search, status, limit }),

  createLicense: (admin: string, tool: ToolKind, form: {
    hwid: string;
    customer_name: string;
    customer_contact: string;
    notes: string;
    plan_key: string;
    custom_days: number;
    start_on_activation: boolean;
    display_label: string;
    app_scope?: string;
  }) => toolCall<{ row: ToolLicense; expire_date_str: string }>(admin, tool, 'createLicense', form),

  updateLicense: (admin: string, tool: ToolKind, licenseKey: string, updates: Partial<ToolLicense>) =>
    toolCall<{ row: ToolLicense }>(admin, tool, 'updateLicense', { license_key: licenseKey, updates }),

  setLicenseStatus: (admin: string, tool: ToolKind, licenseKey: string, status: 'active' | 'paused' | 'revoked') =>
    toolCall<{ row: ToolLicense }>(admin, tool, 'setLicenseStatus', { license_key: licenseKey, status }),

  resetHwid: (admin: string, tool: ToolKind, licenseKey: string) =>
    toolCall<{ row: ToolLicense }>(admin, tool, 'resetHwid', { license_key: licenseKey }),

  extendLicense: (admin: string, tool: ToolKind, licenseKey: string, addDays: number, lifetime = false) =>
    toolCall<{ row: ToolLicense }>(admin, tool, 'extendLicense', { license_key: licenseKey, add_days: addDays, lifetime }),

  deleteLicense: (admin: string, tool: ToolKind, licenseKey: string) =>
    toolCall<{ ok: boolean }>(admin, tool, 'deleteLicense', { license_key: licenseKey }),

  listUsers: (admin: string, tool: ToolKind, search = '', limit = 250) =>
    toolCall<{ rows: ToolUser[] }>(admin, tool, 'listUsers', { search, limit }),

  createUser: (admin: string, tool: ToolKind, form: { full_name: string; contact: string; email: string; notes: string }) =>
    toolCall<{ row: ToolUser }>(admin, tool, 'createUser', form),

  updateUser: (admin: string, tool: ToolKind, id: string, updates: Partial<ToolUser>) =>
    toolCall<{ row: ToolUser }>(admin, tool, 'updateUser', { id, updates }),

  deleteUser: (admin: string, tool: ToolKind, id: string) =>
    toolCall<{ ok: boolean }>(admin, tool, 'deleteUser', { id }),

  listLogs: (admin: string, tool: ToolKind, licenseKey = '', limit = 200) =>
    toolCall<{ rows: ToolLog[] }>(admin, tool, 'listLogs', { license_key: licenseKey, limit }),
};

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
