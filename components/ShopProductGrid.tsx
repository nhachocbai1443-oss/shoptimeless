import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, User } from '../types';
import {
  ProductGroup,
  groupProducts,
  groupMinPrice,
  groupInStock,
} from '../utils/productGroups';

interface ShopProductGridProps {
  // Sản phẩm đã lọc (theo shop, ẩn/hiện, tìm kiếm) và đã sắp xếp
  // như trang cũ. Grid tự gom thành nhóm app rồi mới phân trang
  // theo nhóm (không phân trang theo sản phẩm rồi mới gom, vì thế
  // sẽ xé 1 app ra 2 trang).
  products: Product[];
  user: User | null;
  // null = shop chính, có mã = shop phụ (để tạo link trang chi tiết).
  shopSlug?: string | null;
  categoryInfo: Record<string, { icon: string; desc: string; color: string }>;
  categoryOrder: string[];
}

// Mỗi danh mục 1 trang hiện 6 app (3 hàng x 2 thẻ), bấm số trang
// hoặc mũi tên ← → để lướt sang trang khác, thay cho nút Xem thêm
// cũ (cứ bấm là danh sách dài thêm, càng cuộn càng dài).
const PAGE_SIZE = 6;

// Dãy số trang: ít trang thì hiện hết, nhiều trang thì chỉ hiện
// trang đầu, trang cuối và quanh trang đang xem, còn lại là dấu …
const pageList = (total: number, current: number): (number | '…')[] => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const nums = [...new Set([1, total, current - 1, current, current + 1])]
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push('…');
    out.push(n);
  });
  return out;
};

const ShopProductGrid: React.FC<ShopProductGridProps> = ({
  products,
  user,
  shopSlug = null,
  categoryInfo,
  categoryOrder,
}) => {
  const navigate = useNavigate();
  // Trang đang xem của từng danh mục (mỗi danh mục lật trang riêng).
  const [pages, setPages] = useState<Record<string, number>>({});
  const getPage = (category: string) => pages[category] ?? 1;
  const setPage = (category: string, page: number) =>
    setPages((prev) => ({ ...prev, [category]: page }));

  const isCTV = user?.role === 'ctv';

  // Nhóm sản phẩm theo danh mục (giữ đúng cách nhóm của trang cũ).
  const groupedByCategory = products.reduce((acc, product) => {
    const cat = product.category || 'Khác';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(product);
    return acc;
  }, {} as Record<string, Product[]>);

  // Sắp xếp danh mục theo thứ tự từ Cài đặt, danh mục không có
  // trong Cài đặt thì để cuối (giữ đúng thứ tự của trang cũ).
  const sortedCategories = Object.keys(groupedByCategory).sort((a, b) => {
    const idxA = categoryOrder.indexOf(a);
    const idxB = categoryOrder.indexOf(b);
    if (idxA === -1 && idxB === -1) return 0;
    if (idxA === -1) return 1;
    if (idxB === -1) return -1;
    return idxA - idxB;
  });

  const detailPath = (group: ProductGroup) =>
    shopSlug
      ? `/${shopSlug}/product/${group.products[0].id}`
      : `/product/${group.products[0].id}`;

  const goToGroup = (group: ProductGroup) => {
    if (!groupInStock(group)) return;
    if (group.products.length > 1) {
      navigate(detailPath(group));
    } else {
      navigate(`/checkout/${group.products[0].id}`);
    }
  };

  return (
    <>
      {/* 2 danh mục trên 1 hàng (màn hình lớn), 1 danh mục 1 hàng
          trên điện thoại. Thẻ app nhỏ gọn: 2 thẻ 1 hàng trong mỗi
          danh mục, chữ và nút đều thu lại so với bản trước. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
        {sortedCategories.map((category, sectionIdx) => {
          const catProducts = groupedByCategory[category];
          const groups = groupProducts(catProducts);
          const info = categoryInfo[category];
          const totalPages = Math.max(1, Math.ceil(groups.length / PAGE_SIZE));
          // Tìm kiếm lọc bớt app thì trang đang xem có thể vượt quá
          // tổng số trang mới — kẹp lại trang cuối, khỏi trắng trang.
          const page = Math.min(getPage(category), totalPages);
          const displayedGroups = groups.slice(
            (page - 1) * PAGE_SIZE,
            page * PAGE_SIZE
          );

          // Đổi trang thì cuộn về đầu danh mục đó (không thì trang
          // mới hiện ở trên mà màn hình vẫn đang ở cuối danh mục cũ).
          const goToPage = (next: number) => {
            setPage(category, next);
            document
              .getElementById(`category-section-${sectionIdx}`)
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          };

          return (
            <div
              key={category}
              id={`category-section-${sectionIdx}`}
              // Khung riêng cho từng danh mục: viền hồng nhạt, bóng nhẹ,
              // nền trắng loang hồng nhạt xuống dưới + dải màu ở mép
              // trên — 2 danh mục cạnh nhau không còn lẫn vào nhau,
              // hàng thẻ lệch nhau cũng không lộ nữa.
              className="bg-gradient-to-b from-white via-white to-pink-50/70 rounded-[28px] border border-pink-100 shadow-[0_2px_24px_rgba(244,114,182,0.08)] p-5 sm:p-6 space-y-5 overflow-hidden"
            >
              {/* Dải màu ở mép trên của khung */}
              <div className="h-1.5 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 bg-gradient-to-r from-pink-400 via-fuchsia-400 to-violet-400" />
              {/* Dải tiêu đề: nền pastel hồng-tím nhạt để tiêu đề
                  danh mục tách khỏi lưới thẻ, nhìn như 1 khu riêng */}
              <div className="bg-gradient-to-r from-pink-50 via-purple-50/60 to-transparent rounded-2xl px-4 py-3">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div className="space-y-2">
                    <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-gradient-to-r ${info?.color || 'from-gray-400 to-gray-600'} text-white text-xs font-bold uppercase tracking-wider shadow-sm`}>
                      {info?.icon || '📦'} {category}
                    </div>
                    <h2 className="text-2xl font-cute font-bold text-gray-900">
                      {category}
                    </h2>
                    <p className="text-gray-400 text-sm font-medium">
                      {info?.desc || 'Danh sách sản phẩm'}
                    </p>
                  </div>
                  <div className="text-gray-300 font-mono text-sm hidden md:block">
                    {groups.length} app
                  </div>
                </div>
              </div>

              {/* Đường kẻ ngăn cách tiêu đề với lưới thẻ */}
              <div className="h-px bg-gradient-to-r from-pink-200 via-purple-100 to-transparent" />

              {/* Lưới thẻ app: 1 app = 1 thẻ, dù app đó có bao nhiêu gói */}
              <div className="grid grid-cols-2 gap-4">
                {displayedGroups.map((group) => {
                  const inStock = groupInStock(group);
                  const multi = group.products.length > 1;
                  const image =
                    group.products.find((p) => p.image_url)?.image_url || '';
                  const isHot = group.products.some((p) => p.is_hot);
                  const maxDiscount = Math.max(
                    0,
                    ...group.products.map((p) => Number(p.discount_percent) || 0)
                  );
                  const minPrice = groupMinPrice(group, user);
                  // Các thời hạn có trong nhóm (giữ thứ tự xuất hiện):
                  // khách nhìn thẻ là biết app này có những gói nào.
                  const durations: string[] = [];
                  for (const p of group.products) {
                    const pkg = (p.package || '').trim();
                    if (pkg && !durations.includes(pkg)) durations.push(pkg);
                  }
                  const shownDurations = durations.slice(0, 3);
                  const extraDurations = durations.length - shownDurations.length;

                  return (
                    <div
                      key={group.key}
                      onClick={() => goToGroup(group)}
                      className={`bg-white rounded-3xl border border-slate-100 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all overflow-hidden flex flex-col ${
                        inStock ? 'cursor-pointer' : 'opacity-70'
                      }`}
                    >
                      {/* Vùng ảnh nền xám rất nhạt để ảnh sản phẩm
                          nổi lên trên nền trắng của thẻ */}
                      <div className="relative bg-slate-50">
                        {image ? (
                          <img
                            src={image}
                            alt={group.baseName}
                            className="w-full aspect-[16/10] object-contain"
                          />
                        ) : (
                          <div className="w-full aspect-[16/10] flex items-center justify-center text-5xl bg-gray-50">
                            📦
                          </div>
                        )}
                        {isHot && (
                          <span className="absolute top-2 left-2 bg-red-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-md">
                            🔥 HOT
                          </span>
                        )}
                        {maxDiscount > 0 && (
                          <span className="absolute top-2 right-2 bg-pink-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-md">
                            -{maxDiscount}%
                          </span>
                        )}
                      </div>

                      <div className="p-4 flex flex-col gap-1.5 flex-1">
                        <h3 className="font-cute font-bold text-base text-gray-900 leading-snug">
                          {group.baseName}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {shownDurations.map((d) => (
                            <span
                              key={d}
                              className="text-[10px] font-bold text-purple-500 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-100"
                            >
                              {d}
                            </span>
                          ))}
                          {extraDurations > 0 && (
                            <span className="text-[10px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full border border-gray-100">
                              +{extraDurations}
                            </span>
                          )}
                          <span className="text-[11px] font-bold text-gray-400">
                            {group.products.length} gói
                          </span>
                        </div>
                        <div className="mt-auto pt-2">
                          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wide block">
                            {multi ? 'Giá từ' : 'Giá'}
                          </span>
                          <span className="text-lg font-cute font-bold text-gray-900">
                            {(Number(minPrice) || 0).toLocaleString('vi-VN')}đ
                          </span>
                          {isCTV && (
                            <span className="text-[9px] text-green-500 font-black uppercase tracking-tighter block">
                              Ưu đãi CTV
                            </span>
                          )}
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            goToGroup(group);
                          }}
                          disabled={!inStock}
                          className={`w-full px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
                            inStock
                              ? 'bg-primary hover:bg-pink-600 text-white shadow-md shadow-primary/20'
                              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                          }`}
                        >
                          {!inStock ? (
                            <>
                              <span>⏳</span> Hết hàng
                            </>
                          ) : multi ? (
                            <>
                              <span>🎯</span> Chọn gói
                            </>
                          ) : (
                            <>
                              <span>🛒</span> Mua ngay
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Phân trang: mũi tên ← → và số trang (chỉ hiện khi
                  danh mục có hơn 1 trang). */}
              {totalPages > 1 && (
                <div className="flex flex-col items-center gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page === 1}
                      onClick={() => goToPage(page - 1)}
                      aria-label="Trang trước"
                      className="w-8 h-8 rounded-xl border-2 border-gray-100 bg-white text-gray-600 font-bold hover:border-primary hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center"
                    >
                      ←
                    </button>
                    {pageList(totalPages, page).map((n, i) =>
                      n === '…' ? (
                        <span key={`gap-${i}`} className="px-1 text-gray-300 font-bold">
                          …
                        </span>
                      ) : (
                        <button
                          key={n}
                          type="button"
                          onClick={() => goToPage(n)}
                          className={`min-w-8 h-8 px-2 rounded-xl text-sm font-bold transition-all ${
                            n === page
                              ? 'bg-primary text-white shadow-md shadow-primary/20'
                              : 'border-2 border-gray-100 bg-white text-gray-600 hover:border-primary hover:text-primary'
                          }`}
                        >
                          {n}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      disabled={page === totalPages}
                      onClick={() => goToPage(page + 1)}
                      aria-label="Trang sau"
                      className="w-8 h-8 rounded-xl border-2 border-gray-100 bg-white text-gray-600 font-bold hover:border-primary hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center"
                    >
                      →
                    </button>
                  </div>
                  <p className="text-xs text-gray-300">
                    Trang {page} / {totalPages} · {groups.length} app
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};

export default ShopProductGrid;
