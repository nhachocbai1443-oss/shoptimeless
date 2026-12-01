import React from 'react';

// Icon minh hoạ cho từng danh mục ở hàng thẻ danh mục (kiểu ảnh
// icon của web Melody): vẽ bằng SVG inline nên không cần file ảnh,
// không sợ link hỏng, build vẫn nhận. Tên danh mục được chuẩn hoá
// (bỏ dấu, thường hoá) rồi khớp theo từ khoá; danh mục nào không
// khớp thì dùng lại icon emoji đã đặt trong Cài đặt.

function normalizeName(name: string): string {
  return name
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

type IconKey =
  | 'beauty'
  | 'entertainment'
  | 'ai'
  | 'work'
  | 'music'
  | 'design'
  | 'study'
  | 'vpn'
  | 'health'
  | 'apple'
  | 'tools'
  | 'deal';

// Khớp từ cụ thể trước (ví dụ "nghe nhạc" trước "giải trí" để
// danh mục "GIẢI TRÍ NGHE NHẠC" lấy icon nốt nhạc).
function matchIconKey(normalized: string): IconKey | null {
  if (!normalized) return null;
  if (normalized.includes('nghe nhac')) return 'music';
  if (normalized.includes('giai tri')) return 'entertainment';
  if (normalized.includes('tai khoan ai')) return 'ai';
  if (normalized.includes('lam dep')) return 'beauty';
  if (normalized.includes('hoc tap')) return 'study';
  if (normalized.includes('thiet ke') || normalized.includes('do hoa'))
    return 'design';
  if (normalized.includes('lam viec') || normalized.includes('cong viec'))
    return 'work';
  if (normalized.includes('vpn')) return 'vpn';
  if (normalized.includes('suc khoe')) return 'health';
  if (
    normalized.includes('apple') ||
    normalized.includes('itunes') ||
    normalized.includes('gift card')
  )
    return 'apple';
  if (normalized.includes('cong cu')) return 'tools';
  if (normalized.includes('deal hot')) return 'deal';
  return null;
}

const ICONS: Record<IconKey, React.ReactNode> = {
  // Làm đẹp: thỏi son.
  beauty: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path d="M19 22 V13 L29 9 V22 Z" fill="#ef4444" />
      <rect x="19" y="20" width="10" height="5" fill="#f59e0b" />
      <rect x="18" y="25" width="12" height="15" rx="2" fill="#111827" />
    </svg>
  ),
  // Giải trí: bảng clapperboard.
  entertainment: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <rect x="7" y="18" width="34" height="20" rx="3" fill="#1e293b" />
      <path d="M10 10 H41 L38 18 H7 Z" fill="#334155" />
      <path d="M16 10 L19 10 L16 18 L13 18 Z" fill="#f8fafc" />
      <path d="M24 10 L27 10 L24 18 L21 18 Z" fill="#f8fafc" />
      <path d="M32 10 L35 10 L32 18 L29 18 Z" fill="#f8fafc" />
      <circle cx="14" cy="28" r="1.8" fill="#f8fafc" />
      <circle cx="22" cy="28" r="1.8" fill="#f8fafc" />
      <circle cx="30" cy="28" r="1.8" fill="#f8fafc" />
    </svg>
  ),
  // Tài khoản AI: sao lấp lánh.
  ai: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path
        d="M24 6 L27.5 17.5 L39 21 L27.5 24.5 L24 36 L20.5 24.5 L9 21 L20.5 17.5 Z"
        fill="#8b5cf6"
      />
      <path
        d="M38 30 L39.8 35.2 L45 37 L39.8 38.8 L38 44 L36.2 38.8 L31 37 L36.2 35.2 Z"
        fill="#c084fc"
      />
      <circle cx="11" cy="35" r="2.2" fill="#ddd6fe" />
    </svg>
  ),
  // Làm việc: cặp tài liệu.
  work: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path
        d="M18 15 V11 Q18 8 21 8 H27 Q30 8 30 11 V15"
        fill="none"
        stroke="#1e3a5f"
        strokeWidth="2.5"
      />
      <rect x="8" y="14" width="32" height="22" rx="4" fill="#3b82f6" />
      <rect x="8" y="14" width="32" height="7" rx="3" fill="#1d4ed8" />
      <rect x="21" y="20" width="6" height="5" rx="1" fill="#fbbf24" />
    </svg>
  ),
  // Nghe nhạc: nốt nhạc trên nền hồng.
  music: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <rect x="6" y="6" width="36" height="36" rx="10" fill="#f43f5e" />
      <path
        d="M31 13 V30"
        stroke="#ffffff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M31 13 L38 16"
        stroke="#ffffff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <ellipse
        cx="26"
        cy="32"
        rx="5.2"
        ry="4.2"
        fill="#ffffff"
        transform="rotate(-18 26 32)"
      />
    </svg>
  ),
  // Thiết kế - Đồ họa: tên lửa.
  design: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path d="M15 25 L8 33 L15 31 Z" fill="#f97316" />
      <path d="M33 25 L40 33 L33 31 Z" fill="#f97316" />
      <path
        d="M24 4 C30 10 33 18 33 27 L15 27 C15 18 18 10 24 4 Z"
        fill="#0ea5e9"
      />
      <circle
        cx="24"
        cy="19"
        r="4.5"
        fill="#e0f2fe"
        stroke="#0369a1"
        strokeWidth="1.5"
      />
      <path d="M20 27 L24 39 L28 27 Z" fill="#fbbf24" />
    </svg>
  ),
  // Học tập: laptop (màn hình ghi EDU).
  study: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <rect x="9" y="9" width="30" height="19" rx="2.5" fill="#2563eb" />
      <rect x="12" y="12" width="24" height="13" rx="1" fill="#dbeafe" />
      <text
        x="24"
        y="21.5"
        textAnchor="middle"
        fontSize="8"
        fontWeight="800"
        fill="#f59e0b"
      >
        EDU
      </text>
      <rect x="5" y="28" width="38" height="4.5" rx="2" fill="#1e40af" />
    </svg>
  ),
  // VPN: khiên chắn (ghi VPN).
  vpn: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path
        d="M24 4 L40 9 V22 C40 33 33 41 24 44 C15 41 8 33 8 22 V9 Z"
        fill="#0284c7"
      />
      <path
        d="M24 8.5 L36 12.5 V22 C36 30 31 36.5 24 39.5 C17 36.5 12 30 12 22 V12.5 Z"
        fill="#0ea5e9"
      />
      <text
        x="24"
        y="27"
        textAnchor="middle"
        fontSize="9"
        fontWeight="800"
        fill="#ffffff"
      >
        VPN
      </text>
    </svg>
  ),
  // Sức khỏe: tim + nhịp tim.
  health: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path
        d="M24 42 C12 33 8 25 8 18 C8 12 13 8 18 8 C21 8 23 10 24 12 C25 10 27 8 30 8 C35 8 40 12 40 18 C40 25 36 33 24 42 Z"
        fill="#ef4444"
      />
      <polyline
        points="12,24 18,24 21,19 26,29 29,24 36,24"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  // Apple iTunes Gift Card: quả táo.
  apple: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path
        d="M24 40 C14 40 8 32 8 23 C8 15 14 11 19 11 C21 11 23 12 24 13 C25 12 27 11 29 11 C34 11 40 15 40 23 C40 32 34 40 24 40 Z"
        fill="#374151"
      />
      <path d="M24 13 C24 8 27 5 32 4 C32 9 28 12 24 13 Z" fill="#22c55e" />
      <rect
        x="22.8"
        y="4"
        width="2.6"
        height="8"
        rx="1.2"
        fill="#78350f"
        transform="rotate(10 24 8)"
      />
    </svg>
  ),
  // Công cụ: bánh răng.
  tools: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <g fill="#f97316">
        <rect x="22" y="5" width="4" height="8" rx="1" />
        <g transform="rotate(45 24 24)">
          <rect x="22" y="5" width="4" height="8" rx="1" />
        </g>
        <g transform="rotate(90 24 24)">
          <rect x="22" y="5" width="4" height="8" rx="1" />
        </g>
        <g transform="rotate(135 24 24)">
          <rect x="22" y="5" width="4" height="8" rx="1" />
        </g>
        <circle cx="24" cy="24" r="12" />
      </g>
      <circle cx="24" cy="24" r="5.5" fill="#fff7ed" />
    </svg>
  ),
  // DEAL HOT: hộp quà.
  deal: (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <rect x="9" y="18" width="30" height="20" rx="2" fill="#ec4899" />
      <rect x="7" y="12" width="34" height="7" rx="2" fill="#db2777" />
      <rect x="21" y="12" width="6" height="26" fill="#fbbf24" />
      <path d="M24 12 C20 6 12 7 14 11 C15 14 20 13 24 12 Z" fill="#fbbf24" />
      <path d="M24 12 C28 6 36 7 34 11 C33 14 28 13 24 12 Z" fill="#fbbf24" />
    </svg>
  ),
};

interface CategoryIconProps {
  name: string;
  // Icon emoji đã đặt trong Cài đặt, dùng khi tên danh mục không
  // khớp icon vẽ sẵn nào.
  fallback?: string;
  className?: string;
}

const CategoryIcon: React.FC<CategoryIconProps> = ({
  name,
  fallback,
  className,
}) => {
  const key = matchIconKey(normalizeName(name));
  if (!key) {
    return <span className="text-3xl leading-none">{fallback || '📦'}</span>;
  }
  return (
    <span
      className={className || 'inline-flex w-9 h-9 shrink-0'}
      aria-hidden="true"
    >
      {ICONS[key]}
    </span>
  );
};

export default CategoryIcon;
