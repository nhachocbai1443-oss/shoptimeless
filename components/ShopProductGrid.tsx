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

const INITIAL_SHOW = 6; // Số app hiển thị ban đầu mỗi danh mục
const LOAD_MORE_STEP = 5; // Số app thêm mỗi lần nhấn Xem thêm

const ShopProductGrid: React.FC<ShopProductGridProps> = ({
  products,
  user,
  shopSlug = null,
  categoryInfo,
  categoryOrder,
}) => {
  const navigate = useNavigate();
  const [visibleCounts, setVisibleCounts] = useState<Record<string, number>>({});
  const getVisibleCount = (category: string) => visibleCounts[category] ?? INITIAL_SHOW;
  const handleLoadMore = (category: string) => {
    setVisibleCounts((prev) => ({
      ...prev,
      [category]: (prev[category] ?? INITIAL_SHOW) + LOAD_MORE_STEP,
    }));
  };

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
      {sortedCategories.map((category) => {
        const catProducts = groupedByCategory[category];
        const groups = groupProducts(catProducts);
        const info = categoryInfo[category];
        const visibleCount = getVisibleCount(category);
        const displayedGroups = groups.slice(0, visibleCount);
        const remaining = groups.length - visibleCount;
        const hasMore = remaining > 0;

        return (
          <div key={category} className="space-y-8">
            {/* Category Header (giữ nguyên như trang cũ) */}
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

            {/* Lưới thẻ app: 1 app = 1 thẻ, dù app đó có bao nhiêu gói */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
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
                const shownDurations = durations.slice(0, 4);
                const extraDurations = durations.length - shownDurations.length;

                return (
                  <div
                    key={group.key}
                    onClick={() => goToGroup(group)}
                    className={`bg-white rounded-[28px] border border-slate-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all overflow-hidden flex flex-col ${
                      inStock ? 'cursor-pointer' : 'opacity-70'
                    }`}
                  >
                    <div className="relative bg-white">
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
                        <span className="absolute top-3 left-3 bg-red-500 text-white text-[11px] font-black px-2.5 py-1 rounded-full shadow-md">
                          🔥 HOT
                        </span>
                      )}
                      {maxDiscount > 0 && (
                        <span className="absolute top-3 right-3 bg-pink-500 text-white text-[11px] font-black px-2.5 py-1 rounded-full shadow-md">
                          -{maxDiscount}%
                        </span>
                      )}
                    </div>

                    <div className="p-5 pt-4 flex flex-col gap-2 flex-1">
                      <h3 className="font-cute font-bold text-lg text-gray-900 leading-snug">
                        {group.baseName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {shownDurations.map((d) => (
                          <span
                            key={d}
                            className="text-[11px] font-bold text-purple-500 bg-purple-50 px-2.5 py-1 rounded-full border border-purple-100"
                          >
                            {d}
                          </span>
                        ))}
                        {extraDurations > 0 && (
                          <span className="text-[11px] font-bold text-gray-400 bg-gray-50 px-2.5 py-1 rounded-full border border-gray-100">
                            +{extraDurations}
                          </span>
                        )}
                        <span className="text-[11px] font-bold text-gray-400">
                          {group.products.length} gói
                        </span>
                      </div>
                      <div className="mt-auto pt-2 flex items-end justify-between gap-2">
                        <div className="flex flex-col">
                          <span className="text-[11px] text-gray-400 font-bold uppercase tracking-wide">
                            {multi ? 'Giá từ' : 'Giá'}
                          </span>
                          <span className="text-xl font-cute font-bold text-gray-900">
                            {(Number(minPrice) || 0).toLocaleString('vi-VN')}đ
                          </span>
                          {isCTV && (
                            <span className="text-[9px] text-green-500 font-black uppercase tracking-tighter">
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
                          className={`px-4 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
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
                  </div>
                );
              })}
            </div>

            {/* Nút Xem thêm (đếm theo app, không đếm theo sản phẩm nữa) */}
            {hasMore && (
              <div className="flex flex-col items-center gap-2 pt-2">
                <button
                  onClick={() => handleLoadMore(category)}
                  className="group flex items-center gap-3 bg-white hover:bg-primary border-2 border-primary text-primary hover:text-white px-8 py-3 rounded-2xl font-bold text-sm transition-all shadow-sm hover:shadow-lg hover:shadow-primary/20 hover:-translate-y-0.5 active:scale-95"
                >
                  <span className="text-base group-hover:rotate-180 transition-transform duration-300">⬇️</span>
                  Xem thêm {Math.min(remaining, LOAD_MORE_STEP)} app
                  <span className="bg-primary/10 group-hover:bg-white/20 text-primary group-hover:text-white text-xs font-black px-2 py-0.5 rounded-full transition-colors">
                    còn {remaining}
                  </span>
                </button>
                <p className="text-xs text-gray-300">
                  Đang hiển thị {displayedGroups.length} / {groups.length} app
                </p>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};

export default ShopProductGrid;
