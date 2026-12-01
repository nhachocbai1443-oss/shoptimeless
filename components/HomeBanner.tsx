import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, User } from '../types';
import {
  groupProducts,
  groupMinPrice,
  defaultProduct,
  ProductGroup,
} from '../utils/productGroups';
import { SIDE_BANNER_WINK, SIDE_BANNER_MEITU } from './sideBannerImages';

// Khu banner dau trang chu, kieu Melody: 2 banner doc 2 ben
// (Wink VIP ben trai, Meitu VIP+ ben phai) + slide chinh o giua
// chay 3 san pham noi bat cua chinh shop (CapCut Pro, Meitu SVIP,
// Wink VIP). Banner 2 ben bam vao thi sang trang chi tiet cua
// san pham do. Chi hien banner 2 ben tren desktop (lg tro len).
const FEATURED = ['capcut', 'meitu', 'wink'];

const norm = (s: string) =>
  (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

const fmt = (n: number) => `${(Number(n) || 0).toLocaleString('vi-VN')}đ`;

interface Props {
  products: Product[];
  user: User | null;
  // Mã shop phụ (ShopPage truyền vào): slide + banner bấm vào
  // thì sang trang chi tiết của đúng shop đó. Để trống / null
  // là shop chính.
  shopSlug?: string | null;
}

const HomeBanner: React.FC<Props> = ({ products, user, shopSlug }) => {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const slug = shopSlug || null;

  // Nhom san pham noi bat de lam slide giua.
  const slides = useMemo(() => {
    const visible = products.filter(
      (p) =>
        (p.shop_slug || null) === slug &&
        !p.is_hidden &&
        p.in_stock !== false
    );
    const groups = groupProducts(visible);
    const out: ProductGroup[] = [];
    for (const kw of FEATURED) {
      const g = groups.find((gr) => norm(gr.baseName).includes(kw));
      if (g && !out.includes(g)) out.push(g);
    }
    return out;
  }, [products, slug]);

  // Tu chay slide moi 5 giay.
  useEffect(() => {
    if (slides.length <= 1) return;
    const t = setInterval(
      () => setIndex((i) => (i + 1) % slides.length),
      5000
    );
    return () => clearInterval(t);
  }, [slides.length]);

  const safeIndex = slides.length ? index % slides.length : 0;
  const current = slides[safeIndex] || null;
  const winkGroup = slides.find((g) => norm(g.baseName).includes('wink')) || null;
  const meituGroup = slides.find((g) => norm(g.baseName).includes('meitu')) || null;

  const goDetail = (g: ProductGroup) => {
    const id = defaultProduct(g, user).id;
    navigate(slug ? `/${slug}/product/${id}` : `/product/${id}`);
  };

  const sideBanner = (
    src: string,
    alt: string,
    group: ProductGroup | null
  ) => (
    <div
      onClick={group ? () => goDetail(group) : undefined}
      className={`hidden lg:block w-[190px] xl:w-[210px] shrink-0 rounded-[28px] overflow-hidden shadow-lg shadow-pink-200/60 ${
        group ? 'cursor-pointer hover:opacity-95 transition' : ''
      }`}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="w-full h-full object-cover select-none"
      />
    </div>
  );

  return (
    <div className="flex items-stretch gap-4 h-[300px] md:h-[380px] xl:h-[430px]">
      {/* Banner trai: Wink VIP */}
      {sideBanner(SIDE_BANNER_WINK, 'Wink VIP', winkGroup)}

      {/* Slide chinh o giua */}
      <div className="relative flex-1 min-w-0 overflow-hidden rounded-[28px] bg-gradient-to-br from-pink-100 via-rose-50 to-pink-200 border border-pink-100 shadow-lg shadow-pink-200/60">
        {current ? (
          <div
            key={current.key}
            onClick={() => goDetail(current)}
            className="w-full h-full flex items-center gap-2 md:gap-6 px-5 md:px-10 cursor-pointer animate-fade-in"
          >
            <div className="flex-1 min-w-0">
              <span className="inline-block text-[10px] md:text-xs font-bold uppercase tracking-widest text-pink-500 bg-white/80 px-3 py-1 rounded-full shadow-sm">
                ✦ Sản phẩm nổi bật
              </span>
              <h2 className="font-cute font-bold text-gray-900 text-2xl md:text-4xl xl:text-5xl leading-tight mt-3 truncate">
                {current.baseName}
              </h2>
              <p className="text-pink-600 font-bold text-sm md:text-lg mt-2">
                Giá từ {fmt(groupMinPrice(current, user))}
              </p>
              <span className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 via-fuchsia-500 to-violet-500 text-white text-sm font-bold shadow-md">
                Xem ngay →
              </span>
            </div>
            {defaultProduct(current, user).image_url && (
              <img
                src={defaultProduct(current, user).image_url}
                alt={current.baseName}
                draggable={false}
                className="w-28 h-28 md:w-52 md:h-52 xl:w-64 xl:h-64 object-contain shrink-0 drop-shadow-2xl rounded-3xl"
              />
            )}
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-center px-6">
            <h2 className="font-cute font-bold text-gray-900 text-2xl md:text-4xl">
              Studytimeless <span className="text-primary">Shop</span>
            </h2>
            <p className="text-pink-600 font-bold text-sm md:text-base mt-3">
              Tài khoản Premium giá tốt — giao nhanh, bảo hành rõ ràng
            </p>
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('category-section-0')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="mt-5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 via-fuchsia-500 to-violet-500 text-white text-sm font-bold shadow-md"
            >
              Xem sản phẩm ↓
            </button>
          </div>
        )}

        {/* Mui ten + cham chuyen slide */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Slide trước"
              onClick={(e) => {
                e.stopPropagation();
                setIndex(
                  (safeIndex - 1 + slides.length) % slides.length
                );
              }}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 md:w-10 md:h-10 rounded-full bg-white/90 shadow-md text-gray-700 text-lg font-bold flex items-center justify-center hover:bg-white"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Slide sau"
              onClick={(e) => {
                e.stopPropagation();
                setIndex((safeIndex + 1) % slides.length);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 md:w-10 md:h-10 rounded-full bg-white/90 shadow-md text-gray-700 text-lg font-bold flex items-center justify-center hover:bg-white"
            >
              ›
            </button>
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
              {slides.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIndex(i);
                  }}
                  className={`h-2 rounded-full transition-all ${
                    i === safeIndex
                      ? 'w-6 bg-pink-500'
                      : 'w-2 bg-white/80 hover:bg-white'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Banner phai: Meitu VIP+ */}
      {sideBanner(SIDE_BANNER_MEITU, 'Meitu VIP+', meituGroup)}
    </div>
  );
};

export default HomeBanner;
