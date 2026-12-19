import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, User } from '../types';
import {
  ProductGroup,
  groupProducts,
  groupMinPrice,
  groupInStock,
} from '../utils/productGroups';
import CategoryIcon from './CategoryIcon';

interface ShopProductGridProps {
  // Sản phẩm đã lọc (theo shop, ẩn/hiện, tìm kiếm) và đã sắp xếp
  // như trang cũ. Grid tự gom thành nhóm app rồi mới bày ra từng
  // hàng ngang (không gom sau khi cắt trang, vì thế sẽ xé 1 app
  // ra 2 trang).
  products: Product[];
  user: User | null;
  // null = shop chính, có mã = shop phụ (để tạo link trang chi tiết).
  shopSlug?: string | null;
  categoryInfo: Record<string, { icon: string; desc: string; color: string }>;
  categoryOrder: string[];
  // Tên các danh mục đang ẩn (khách không thấy, admin/chủ shop xem kiểm tra vẫn thấy).
  hiddenCategories?: string[];
}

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

// Chuẩn hoá tên danh mục để nhận diện mục "Deal hot" bất kể viết
// hoa/thường hay có dấu: "DEAL HOT", "Deal hot", "Deal Hot" đều khớp.
const normalizeCategoryName = (name: string): string =>
  (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();

// Màu nền khung từng thẻ sản phẩm, xoay vòng 6 tông pastel nhạt để
// thẻ tách khỏi nền trắng của khung danh mục (thẻ trắng trên nền
// trắng nhìn không rõ). Viết đủ tên class để Tailwind nhận diện.
// Vùng ảnh trong thẻ giữ nền trắng để ảnh sản phẩm nổi lên.
const CARD_COLORS = [
  { bg: 'bg-violet-50', border: 'border-violet-100' },
  { bg: 'bg-sky-50', border: 'border-sky-100' },
  { bg: 'bg-emerald-50', border: 'border-emerald-100' },
  { bg: 'bg-amber-50', border: 'border-amber-100' },
  { bg: 'bg-rose-50', border: 'border-rose-100' },
  { bg: 'bg-cyan-50', border: 'border-cyan-100' },
];

const ShopProductGrid: React.FC<ShopProductGridProps> = ({
  products,
  user,
  shopSlug = null,
  categoryInfo,
  categoryOrder,
  hiddenCategories = [],
}) => {
  const navigate = useNavigate();
  // Hàng ngang của từng danh mục (để kéo chuột, bấm mũi tên, tính trang).
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // Trang đang xem + tổng số trang của từng danh mục, tính từ vị
  // trí cuộn ngang: 1 trang = 1 lần cuộn hết chiều rộng khung.
  const [pageInfo, setPageInfo] = useState<
    Record<string, { current: number; total: number }>
  >({});
  // Chặn click vào thẻ ngay sau khi vừa kéo chuột (kéo thì không
  // tính là bấm vào thẻ).
  const suppressClickRef = useRef(false);
  const dragRef = useRef<{
    el: HTMLDivElement;
    startX: number;
    startScroll: number;
    dragged: boolean;
    captured: boolean;
    lastX: number;
    lastTime: number;
    velocity: number;
  } | null>(null);
  // Animation quán tính sau khi thả chuột (kéo mạnh thì hàng trôi
  // thêm một đoạn rồi dừng hẳn, như vuốt trên điện thoại).
  const inertiaRef = useRef<number | null>(null);
  const cancelInertia = () => {
    if (inertiaRef.current !== null) {
      cancelAnimationFrame(inertiaRef.current);
      inertiaRef.current = null;
    }
  };

  // Danh mục đang chọn ở hàng thẻ danh mục phía trên (null = Tất cả).
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  // Bấm 1 thẻ danh mục thì CHUYỂN luôn sang danh mục đó: đưa khung
  // của danh mục đó lên đầu (ngay dưới hàng thẻ), các khung khác
  // vẫn ở bên dưới theo thứ tự cũ — đủ danh mục, không ẩn khung
  // nào. Bấm lại thẻ đang chọn thì bỏ chọn, về thứ tự gốc (mặc
  // định đã hiện tất cả rồi nên không cần thẻ "Tất cả" riêng).
  const selectCategory = (category: string) => {
    setActiveCategory((prev) => (prev === category ? null : category));
  };

  const isCTV = user?.role === 'ctv';

  // Admin (và chủ shop phụ khi xem đúng shop của mình) xem để kiểm
  // tra thì vẫn thấy danh mục đang ẩn; khách và CTV thì không.
  const canSeeHidden =
    user?.role === 'admin' ||
    (user?.role === 'subadmin' && !!shopSlug && user.shop_slug === shopSlug);

  // Mục "Deal hot" của shop này (nếu Cài đặt có danh mục đó):
  // sản phẩm được bấm sao (is_hot) ở trang quản trị sẽ hiện THÊM
  // ở mục này, ngoài danh mục gốc của nó — bỏ sao thì chỉ còn ở
  // danh mục gốc. Shop nào chưa có danh mục Deal hot trong Cài
  // đặt thì sao chỉ là cờ HOT như cũ, không hiện thêm khung nào.
  const dealHotCategory = useMemo(
    () =>
      categoryOrder.find((c) =>
        normalizeCategoryName(c).includes('deal hot')
      ) || null,
    [categoryOrder]
  );

  // Nhóm sản phẩm theo danh mục (giữ đúng cách nhóm của trang cũ).
  // Bọc useMemo để các mảng dẫn xuất giữ nguyên tham chiếu khi
  // products không đổi — nếu không, useEffect của mũi tên hàng
  // danh mục (phụ thuộc vào mảng đó) sẽ chạy sau mỗi lần render
  // rồi setState tiếp, thành vòng lặp render vô hạn làm trang đơ,
  // bấm Chọn gói / Mua ngay không được.
  const groupedByCategory = useMemo(
    () =>
      products.reduce((acc, product) => {
        const cat = product.category || 'Khác';
        // Sản phẩm thuộc danh mục đang ẩn thì khách không thấy.
        if (!canSeeHidden && hiddenCategories.includes(cat)) return acc;
        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(product);
        // Được bấm sao (is_hot) thì hiện thêm ở mục Deal hot,
        // vẫn ở nguyên danh mục cũ ở trên. Sản phẩm vốn thuộc
        // danh mục Deal hot rồi thì không nhân đôi. Mục Deal hot
        // đang ẩn thì khách cũng không thấy bản sao ở đó.
        if (
          product.is_hot &&
          dealHotCategory &&
          cat !== dealHotCategory &&
          (canSeeHidden || !hiddenCategories.includes(dealHotCategory))
        ) {
          if (!acc[dealHotCategory]) acc[dealHotCategory] = [];
          acc[dealHotCategory].push(product);
        }
        return acc;
      }, {} as Record<string, Product[]>),
    [products, canSeeHidden, hiddenCategories, dealHotCategory]
  );

  // Sắp xếp danh mục theo thứ tự từ Cài đặt, danh mục không có
  // trong Cài đặt thì để cuối (giữ đúng thứ tự của trang cũ).
  const sortedCategories = useMemo(
    () =>
      Object.keys(groupedByCategory).sort((a, b) => {
        const idxA = categoryOrder.indexOf(a);
        const idxB = categoryOrder.indexOf(b);
        if (idxA === -1 && idxB === -1) return 0;
        if (idxA === -1) return 1;
        if (idxB === -1) return -1;
        return idxA - idxB;
      }),
    [groupedByCategory, categoryOrder]
  );

  // Hàng thẻ hiện TẤT CẢ danh mục trong Cài đặt (kể cả danh mục
  // chưa có sản phẩm, để bấm vào xem + thêm sản phẩm sau), rồi tới
  // các danh mục có sản phẩm nhưng chưa có trong Cài đặt.
  const navCategories: string[] = useMemo(() => {
    const list: string[] = [];
    for (const c of categoryOrder) {
      if (!list.includes(c)) list.push(c);
    }
    for (const c of sortedCategories) {
      if (!list.includes(c)) list.push(c);
    }
    return list;
  }, [categoryOrder, sortedCategories]);

  // Khách/CTV không thấy thẻ của danh mục đang ẩn; admin/chủ shop
  // xem để kiểm tra thì vẫn thấy.
  const visibleNavCategories = useMemo(
    () =>
      canSeeHidden
        ? navCategories
        : navCategories.filter((c) => !hiddenCategories.includes(c)),
    [navCategories, canSeeHidden, hiddenCategories]
  );

  // Thứ tự khung hiển thị: đang chọn 1 danh mục thì đưa khung đó
  // lên đầu, các khung khác vẫn ở bên dưới theo thứ tự cũ (đủ
  // danh mục, không ẩn khung nào).
  const visibleCategories =
    activeCategory === null
      ? sortedCategories
      : [
          activeCategory,
          ...sortedCategories.filter((c) => c !== activeCategory),
        ];

  // --- Hàng thẻ danh mục: kéo giữ chuột để lướt + mũi tên trái/phải ---
  const navRowRef = useRef<HTMLDivElement | null>(null);
  const navDragRef = useRef<{
    startX: number;
    startScroll: number;
    dragged: boolean;
    captured: boolean;
  } | null>(null);
  const navSuppressClickRef = useRef(false);
  // Mũi tên chỉ hiện khi hàng còn cuộn được về hướng đó.
  const [navCanScroll, setNavCanScroll] = useState({ left: false, right: false });
  const updateNavArrows = () => {
    const el = navRowRef.current;
    if (!el) return;
    const next = {
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    };
    // Chỉ setState khi giá trị thật sự đổi (giữ nguyên tham chiếu
    // cũ thì React bỏ qua, tránh render thừa).
    setNavCanScroll((prev) =>
      prev.left === next.left && prev.right === next.right ? prev : next
    );
  };
  useEffect(() => {
    updateNavArrows();
    window.addEventListener('resize', updateNavArrows);
    return () => window.removeEventListener('resize', updateNavArrows);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleNavCategories]);
  const scrollNav = (dir: 1 | -1) => {
    const el = navRowRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };
  const beginNavDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.currentTarget;
    navDragRef.current = {
      startX: e.clientX,
      startScroll: el.scrollLeft,
      dragged: false,
      captured: false,
    };
  };
  const moveNavDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = navDragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 6) {
      d.dragged = true;
      if (!d.captured) {
        // Chỉ bắt sự kiện khi đã chắc là đang kéo (không phải
        // bấm) — bắt ngay từ lúc bấm sẽ làm mất click của thẻ
        // danh mục, giống lỗi ở hàng sản phẩm.
        d.captured = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
    if (d.dragged) e.currentTarget.scrollLeft = d.startScroll - dx;
  };
  const endNavDrag = () => {
    if (navDragRef.current?.dragged) {
      // Nhả chuột xong mới có sự kiện click: chặn cú click đó để
      // khỏi chọn nhầm thẻ vừa kéo qua.
      navSuppressClickRef.current = true;
      setTimeout(() => {
        navSuppressClickRef.current = false;
      }, 50);
    }
    navDragRef.current = null;
  };
  const onNavClickCapture = (e: React.MouseEvent) => {
    if (navSuppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      navSuppressClickRef.current = false;
    }
  };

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

  // Tính lại trang của 1 danh mục từ vị trí cuộn hiện tại.
  const updatePageInfo = (category: string) => {
    const el = rowRefs.current[category];
    if (!el || el.clientWidth === 0) return;
    const total = Math.max(1, Math.ceil(el.scrollWidth / el.clientWidth));
    const current = Math.min(
      total,
      Math.floor(el.scrollLeft / el.clientWidth) + 1
    );
    setPageInfo((prev) => {
      const old = prev[category];
      if (old && old.current === current && old.total === total) return prev;
      return { ...prev, [category]: { current, total } };
    });
  };

  // Lọc/tìm kiếm đổi danh sách hoặc cửa sổ đổi kích thước thì tính
  // lại trang; danh sách đổi thì đưa các hàng về đầu (không thì hàng
  // có thể kẹt ở trang cũ trong khi danh sách mới ngắn hơn).
  useEffect(() => {
    const refresh = () => sortedCategories.forEach(updatePageInfo);
    Object.values(rowRefs.current).forEach((el) => {
      if (el) el.scrollLeft = 0;
    });
    // Danh sách đổi (lọc/tìm kiếm) thì bỏ chọn danh mục cũ.
    setActiveCategory(null);
    requestAnimationFrame(refresh);
    window.addEventListener('resize', refresh);
    return () => window.removeEventListener('resize', refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products]);

  // Cuộn tới trang n của 1 danh mục (mũi tên 2 bên và số trang dùng chung).
  const scrollToPage = (category: string, page: number) => {
    const el = rowRefs.current[category];
    if (!el) return;
    cancelInertia();
    el.scrollTo({ left: (page - 1) * el.clientWidth, behavior: 'smooth' });
  };

  // --- Kéo chuột để lướt ngang (chuột máy tính; cảm ứng thì vuốt
  // như bình thường, trình duyệt tự cuộn) ---
  const beginDrag =
    (category: string) => (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const el = rowRefs.current[category];
      if (!el) return;
      cancelInertia();
      dragRef.current = {
        el,
        startX: e.clientX,
        startScroll: el.scrollLeft,
        dragged: false,
        captured: false,
        lastX: e.clientX,
        lastTime: performance.now(),
        velocity: 0,
      };
      el.style.scrollBehavior = 'auto';
    };

  const moveDrag =
    (category: string) => (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const el = rowRefs.current[category];
      if (!drag || !el) return;
      const dx = e.clientX - drag.startX;
      if (Math.abs(dx) > 6) {
        drag.dragged = true;
        if (!drag.captured) {
          // Chỉ bắt sự kiện khi đã chắc là đang kéo (không phải
          // bấm): bắt ngay từ lúc bấm sẽ làm trình duyệt đổi đích
          // của cú click sang hàng ngang, thẻ sản phẩm không nhận
          // được click nên bấm Chọn gói / Mua ngay không chạy.
          // Bắt muộn thế này vẫn giữ kéo nhanh ra ngoài khung.
          drag.captured = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }
      if (drag.dragged) {
        // Vận tốc kéo (px/ms), làm mượt để tính quán tính lúc thả.
        const now = performance.now();
        const dt = Math.max(1, now - drag.lastTime);
        const instV = (e.clientX - drag.lastX) / dt;
        drag.velocity = drag.velocity * 0.7 + instV * 0.3;
        drag.lastX = e.clientX;
        drag.lastTime = now;
        el.scrollLeft = drag.startScroll - dx;
      }
    };

  const endDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.dragged) {
      // Nhả chuột xong mới có sự kiện click: chặn cú click đó để
      // khỏi mở nhầm thẻ vừa kéo qua.
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 50);
      // Quán tính: hàng trôi tiếp theo hướng vừa kéo rồi dừng dần.
      const el = drag.el;
      let v = -drag.velocity * 16;
      const step = () => {
        v *= 0.95;
        if (Math.abs(v) < 0.5) {
          inertiaRef.current = null;
          return;
        }
        el.scrollLeft += v;
        inertiaRef.current = requestAnimationFrame(step);
      };
      inertiaRef.current = requestAnimationFrame(step);
    }
    Object.values(rowRefs.current).forEach((el) => {
      if (el) el.style.scrollBehavior = '';
    });
  };

  const onRowClickCapture = (e: React.MouseEvent) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  return (
    // Bọc nav + các khung trong 1 div để không bị space-y-20 của
    // trang cha chèn khoảng cách lớn giữa nav và khung đầu tiên.
    <div className="flex flex-col gap-6">
      {/* Hàng thẻ danh mục kiểu Melody, đặt trong khung màu giống
          khung danh mục bên dưới: 1 thẻ cho mỗi danh mục trong
          Cài đặt (kể cả chưa có sản phẩm; danh mục đang ẩn thì
          khách không thấy thẻ). Không có thẻ "Tất cả" vì mặc định
          đã hiện tất cả. Bấm thẻ nào thì đưa khung đó lên đầu, các
          khung khác vẫn ở bên dưới; bấm lại thẻ đang chọn thì về
          thứ tự gốc. Kéo giữ chuột (hoặc bấm 2 mũi tên 2 bên) để
          lướt xem hết các thẻ. */}
      {sortedCategories.length > 0 && (
        <div className="bg-gradient-to-b from-white via-white to-pink-50/70 rounded-[28px] border border-pink-100 shadow-[0_2px_24px_rgba(244,114,182,0.08)] p-5 sm:p-6 overflow-hidden">
          {/* Dải màu ở mép trên của khung, giống khung danh mục */}
          <div className="h-1.5 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 bg-gradient-to-r from-pink-400 via-fuchsia-400 to-violet-400" />
          {/* Bọc hàng thẻ trong relative để đặt 2 mũi tên trái/phải;
              kéo giữ chuột để lướt ngang như hàng sản phẩm. */}
          <div className="relative">
            <div
              ref={navRowRef}
              onScroll={updateNavArrows}
              onPointerDown={beginNavDrag}
              onPointerMove={moveNavDrag}
              onPointerUp={endNavDrag}
              onPointerCancel={endNavDrag}
              onPointerLeave={endNavDrag}
              onClickCapture={onNavClickCapture}
              onDragStart={(e) => e.preventDefault()}
              style={{ touchAction: 'pan-x' }}
              className="flex gap-3 overflow-x-auto pt-5 pb-1 cursor-grab active:cursor-grabbing select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
          {visibleNavCategories.map((category) => {
            const info = categoryInfo[category];
            const active = activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => selectCategory(category)}
                className={`flex flex-col items-center justify-center gap-1.5 w-[104px] sm:w-[112px] shrink-0 py-3 rounded-2xl border-2 shadow-sm transition-all ${
                  active
                    ? 'bg-pink-50 border-pink-400 text-pink-600 shadow-md shadow-pink-100'
                    : 'bg-white border-pink-100 text-gray-700 hover:border-pink-300 hover:-translate-y-0.5'
                }`}
              >
                <CategoryIcon name={category} fallback={info?.icon} />
                <span
                  className="text-xs font-bold leading-tight text-center px-1"
                  style={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {category}
                </span>
              </button>
            );
          })}
            </div>
            {navCanScroll.left && (
              <button
                type="button"
                onClick={() => scrollNav(-1)}
                aria-label="Xem danh mục trước"
                className="absolute left-1 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white shadow-lg border border-pink-100 text-pink-500 text-2xl leading-none flex items-center justify-center hover:bg-pink-50"
              >
                ‹
              </button>
            )}
            {navCanScroll.right && (
              <button
                type="button"
                onClick={() => scrollNav(1)}
                aria-label="Xem danh mục sau"
                className="absolute right-1 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white shadow-lg border border-pink-100 text-pink-500 text-2xl leading-none flex items-center justify-center hover:bg-pink-50"
              >
                ›
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mỗi danh mục 1 khung riêng, trong khung là hàng ngang 2 tầng
          (2 hàng app), thẻ app nhỏ để hiện được nhiều app cùng lúc. */}
      <div className="flex flex-col gap-10">
        {visibleCategories.map((category, sectionIdx) => {
          const catProducts = groupedByCategory[category] || [];
          const info = categoryInfo[category];
          // Danh mục chưa có sản phẩm (mới thêm trong Cài đặt):
          // hiện khung trống để biết mà thêm sản phẩm sau.
          if (catProducts.length === 0) {
            return (
              <div
                key={category}
                id={`category-section-${sectionIdx}`}
                className="scroll-mt-24 bg-gradient-to-b from-white via-white to-pink-50/70 rounded-[28px] border border-pink-100 shadow-[0_2px_24px_rgba(244,114,182,0.08)] p-5 sm:p-6 space-y-5 overflow-hidden"
              >
                <div className="h-1.5 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 bg-gradient-to-r from-pink-400 via-fuchsia-400 to-violet-400" />
                <div className="bg-gradient-to-r from-pink-50 via-purple-50/60 to-transparent rounded-2xl px-4 py-3">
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
                </div>
                <p className="text-center text-gray-400 text-sm font-medium py-6">
                  Chưa có sản phẩm trong danh mục này. Thêm sản phẩm trong
                  trang Quản trị để hiện ở đây nhé.
                </p>
              </div>
            );
          }
          const groups = groupProducts(catProducts);
          const { current: page = 1, total: totalPages = 1 } =
            pageInfo[category] || {};

          return (
            <div
              key={category}
              id={`category-section-${sectionIdx}`}
              // Khung riêng cho từng danh mục: viền hồng nhạt, bóng nhẹ,
              // nền trắng loang hồng nhạt xuống dưới + dải màu ở mép trên.
              className="scroll-mt-24 bg-gradient-to-b from-white via-white to-pink-50/70 rounded-[28px] border border-pink-100 shadow-[0_2px_24px_rgba(244,114,182,0.08)] p-5 sm:p-6 space-y-5 overflow-hidden"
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

              {/* Đường kẻ ngăn cách tiêu đề với hàng sản phẩm */}
              <div className="h-px bg-gradient-to-r from-pink-200 via-purple-100 to-transparent" />

              {/* Hàng ngang 2 tầng: giữ chuột kéo qua lại (thả ra
                  hàng trôi thêm một đoạn rồi dừng), hoặc bấm mũi tên
                  to 2 bên để sang trang. */}
              <div className="relative">
                <div
                  ref={(el) => {
                    rowRefs.current[category] = el;
                  }}
                  onScroll={() => updatePageInfo(category)}
                  onPointerDown={beginDrag(category)}
                  onPointerMove={moveDrag(category)}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onPointerLeave={endDrag}
                  onClickCapture={onRowClickCapture}
                  onDragStart={(e) => e.preventDefault()}
                  style={{ touchAction: 'pan-x' }}
                  className="grid grid-flow-col grid-rows-2 auto-cols-[150px] sm:auto-cols-[165px] gap-4 overflow-x-auto py-2 select-none cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {groups.map((group, cardIdx) => {
                    const inStock = groupInStock(group);
                    const multi = group.products.length > 1;
                    // Màu nền thẻ xoay vòng theo vị trí trong hàng.
                    const cardColor =
                      CARD_COLORS[cardIdx % CARD_COLORS.length];
                    const image =
                      group.products.find((p) => p.image_url)?.image_url ||
                      '';
                    const isHot = group.products.some((p) => p.is_hot);
                    const maxDiscount = Math.max(
                      0,
                      ...group.products.map(
                        (p) => Number(p.discount_percent) || 0
                      )
                    );
                    const minPrice = groupMinPrice(group, user);
                    // Các thời hạn có trong nhóm (giữ thứ tự xuất hiện):
                    // khách nhìn thẻ là biết app này có những gói nào.
                    const durations: string[] = [];
                    for (const p of group.products) {
                      const pkg = (p.package || '').trim();
                      if (pkg && !durations.includes(pkg)) durations.push(pkg);
                    }
                    const shownDurations = durations.slice(0, 2);
                    const extraDurations =
                      durations.length - shownDurations.length;

                    return (
                      <div
                        key={group.key}
                        onClick={() => goToGroup(group)}
                        className={`${cardColor.bg} ${cardColor.border} rounded-2xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all overflow-hidden flex flex-col ${
                          inStock ? 'cursor-pointer' : 'opacity-70'
                        }`}
                      >
                        <div className="relative bg-white">
                          {image ? (
                            <img
                              src={image}
                              alt={group.baseName}
                              draggable={false}
                              className="w-full aspect-[16/10] object-contain pointer-events-none"
                            />
                          ) : (
                            <div className="w-full aspect-[16/10] flex items-center justify-center text-5xl bg-white">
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

                        <div className="p-2.5 flex flex-col gap-1 flex-1">
                          <h3
                            className="font-cute font-bold text-xs text-gray-900 leading-snug"
                            style={{
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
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
                            <span className="text-sm font-cute font-bold text-gray-900">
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
                            className={`w-full px-2 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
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

                {/* Mũi tên to 2 bên hàng sản phẩm */}
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => scrollToPage(category, page - 1)}
                  aria-label="Trang trước"
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/95 border-2 border-pink-100 shadow-xl text-2xl font-black text-gray-700 hover:bg-primary hover:text-white hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center z-10"
                >
                  ←
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => scrollToPage(category, page + 1)}
                  aria-label="Trang sau"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/95 border-2 border-pink-100 shadow-xl text-2xl font-black text-gray-700 hover:bg-primary hover:text-white hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center z-10"
                >
                  →
                </button>
              </div>

              {/* Phân trang: số trang (chỉ hiện khi danh mục có hơn 1 trang). */}
              {totalPages > 1 && (
                <div className="flex flex-col items-center gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page === 1}
                      onClick={() => scrollToPage(category, page - 1)}
                      aria-label="Trang trước"
                      className="w-8 h-8 rounded-xl border-2 border-gray-100 bg-white text-gray-600 font-bold hover:border-primary hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center"
                    >
                      ←
                    </button>
                    {pageList(totalPages, page).map((n, i) =>
                      n === '…' ? (
                        <span
                          key={`gap-${i}`}
                          className="px-1 text-gray-300 font-bold"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={n}
                          type="button"
                          onClick={() => scrollToPage(category, n)}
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
                      onClick={() => scrollToPage(category, page + 1)}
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
    </div>
  );
};

export default ShopProductGrid;
