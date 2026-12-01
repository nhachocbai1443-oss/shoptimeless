import React from 'react';

// ============================================================
// Sửa đánh giá thật của shop tại mảng REVIEWS bên dưới: thêm,
// bớt hoặc sửa nội dung rồi đẩy code là web tự cập nhật. Số sao
// trung bình và tổng số đánh giá tự tính theo danh sách này.
// ============================================================
interface Review {
  stars: number;
  text: string;
  product: string;
  // Tên đã che, vd "dt***2".
  name: string;
  // 2 chữ trong vòng tròn avatar.
  initials: string;
  // vd "3 ngày trước".
  time: string;
}

const REVIEWS: Review[] = [
  {
    stars: 5,
    text: 'Nhân viên hỗ trợ nhanh, sp tốt.',
    product: 'Canva Pro 1 năm',
    name: 'dt***2',
    initials: 'DT',
    time: '3 ngày trước',
  },
  {
    stars: 5,
    text: 'Mua xong nhận tài khoản trong vài phút, dùng ngon, shop rep nhanh.',
    product: 'ChatGPT Plus 1 năm',
    name: 'tr***e',
    initials: 'TR',
    time: '1 tuần trước',
  },
  {
    stars: 5,
    text: 'Giá rẻ hơn chỗ khác mà tài khoản chính chủ, dùng 2 tháng rồi vẫn ổn.',
    product: 'Netflix Premium 1 tháng',
    name: 'ho***m',
    initials: 'HO',
    time: '1 tháng trước',
  },
  {
    stars: 5,
    text: 'Shop uy tín, tài khoản lỗi được đổi mới ngay, rất yên tâm.',
    product: 'CapCut Pro 1 năm',
    name: 'nn***m',
    initials: 'NN',
    time: '4 tuần trước',
  },
  {
    stars: 5,
    text: 'Mua Spotify cho cả nhà dùng chung tiện, giá quá tốt.',
    product: 'Spotify Premium 1 năm',
    name: 'an***7',
    initials: 'AN',
    time: '2 tuần trước',
  },
  {
    stars: 5,
    text: 'Tài khoản dùng riêng, không lo bị đá, hỗ trợ nhiệt tình.',
    product: 'Grok Super 1 tháng',
    name: 'ph***9',
    initials: 'PH',
    time: '5 ngày trước',
  },
];

const FEATURES = [
  {
    icon: '🛡️',
    title: 'Bảo hành rõ ràng',
    desc: 'Cam kết bảo hành 1 đổi 1 nếu lỗi từ hệ thống hoặc sản phẩm không dùng được.',
  },
  {
    icon: '⚡',
    title: 'Giao hàng tốc độ',
    desc: 'Đơn giao tự động xử lý nhanh, đa số hoàn tất trong vài phút sau khi thanh toán.',
  },
  {
    icon: '🎧',
    title: 'Hỗ trợ 24/7',
    desc: 'Liên hệ qua chat hỗ trợ, Zalo hoặc Messenger để được hỗ trợ xuyên suốt quá trình sử dụng.',
  },
];

const AVATAR_COLORS = [
  'bg-purple-100 text-purple-600',
  'bg-pink-100 text-pink-600',
  'bg-blue-100 text-blue-600',
  'bg-green-100 text-green-600',
  'bg-amber-100 text-amber-600',
  'bg-teal-100 text-teal-600',
];

// 2 mục cuối trang bán hàng: đánh giá khách hàng + tại sao chọn shop.
// Dùng chung cho trang chủ chính và trang shop phụ.
const ShopBottomSections: React.FC = () => {
  const avg = (
    REVIEWS.reduce((s, r) => s + r.stars, 0) / REVIEWS.length
  ).toFixed(1);

  return (
    <div className="space-y-10">
      {/* Phản hồi từ khách hàng */}
      <section className="bg-white rounded-[28px] border border-pink-100 shadow-[0_2px_24px_rgba(244,114,182,0.08)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-2xl font-cute font-bold text-gray-900 flex items-center gap-2">
              <span>💬</span> Phản hồi từ khách hàng
            </h2>
            <p className="text-gray-400 text-sm font-medium">
              Những đánh giá thật từ khách đã mua hàng trên shop.
            </p>
          </div>
          <div className="bg-white border border-gray-100 shadow-sm rounded-full px-4 py-2 text-sm font-bold text-gray-800 whitespace-nowrap w-fit">
            ⭐ {avg}/5 <span className="text-gray-400 font-medium">từ {REVIEWS.length} đánh giá</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {REVIEWS.map((r, i) => (
            <div
              key={`${r.name}-${i}`}
              className="bg-gray-50/70 border border-gray-100 rounded-3xl p-5 flex flex-col gap-3"
            >
              <div className="text-amber-400 tracking-widest text-sm">
                {'★'.repeat(r.stars)}
                {'☆'.repeat(5 - r.stars)}
              </div>
              <p className="text-sm text-gray-700 font-medium leading-relaxed flex-1">
                {r.text}
              </p>
              <p className="text-xs text-gray-400 font-medium">
                📦 {r.product}
              </p>
              <div className="h-px bg-gray-200/70" />
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-full font-black text-xs flex items-center justify-center shrink-0 ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}
                >
                  {r.initials}
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-900">{r.name}</p>
                  <p className="text-xs text-gray-400">
                    Đã mua hàng • {r.time}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tại sao chọn chúng tôi? */}
      <section className="bg-white rounded-[28px] border border-pink-100 shadow-[0_2px_24px_rgba(244,114,182,0.08)] p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-2xl font-cute font-bold text-gray-900">
            Tại sao chọn chúng tôi?
          </h2>
          <p className="text-gray-400 text-sm font-medium">
            Cam kết minh bạch - nhanh chóng - hỗ trợ tận tâm
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="bg-gray-50/70 border border-gray-100 rounded-3xl p-5 space-y-3"
            >
              <div className="w-11 h-11 rounded-2xl bg-pink-50 text-2xl flex items-center justify-center">
                {f.icon}
              </div>
              <h3 className="font-bold text-gray-900">{f.title}</h3>
              <p className="text-sm text-gray-500 font-medium leading-relaxed">
                {f.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default ShopBottomSections;
