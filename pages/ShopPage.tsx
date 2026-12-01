import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs, query, where, doc, getDoc } from 'firebase/firestore';
import { Product, User, Category } from '../types';
import ShopProductGrid from '../components/ShopProductGrid';
import ShopBottomSections from '../components/ShopBottomSections';
import HomeBanner from '../components/HomeBanner';
import { RESERVED_SLUGS, getShopSettings } from '../utils/shop';

interface Props {
  user: User | null;
}

const DEFAULT_CATEGORY_INFO: Record<string, { icon: string; desc: string; color: string }> = {
  'Học Tập – Công việc – Đồ họa': { icon: '🎓', desc: 'Học tập / làm việc hiệu quả hơn với các tài khoản bản quyền.', color: 'from-blue-500 to-indigo-600' },
  'CÔNG CỤ': { icon: '🛠️', desc: 'Các công cụ hỗ trợ đắc lực cho mọi nhu cầu.', color: 'from-orange-400 to-red-500' },
  'TÀI KHOẢN AI': { icon: '🤖', desc: 'Các công cụ AI mạnh mẽ nhất hiện nay với giá ưu đãi ...', color: 'from-emerald-400 to-teal-600' },
  'GIẢI TRÍ NGHE NHẠC': { icon: '🎵', desc: 'Giải trí thả ga, không lo về giá...', color: 'from-purple-500 to-pink-600' },
};

// Trang sản phẩm riêng của 1 shop phụ, dạng khách.
// Link: /#/mã-link. Trang này KHÔNG hiện username của admin phụ,
// chỉ hiện tên shop, vì đăng nhập chỉ cần username.
const ShopPage: React.FC<Props> = ({ user }) => {
  const { shopSlug } = useParams<{ shopSlug: string }>();
  const [shop, setShop] = useState<User | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryInfo, setCategoryInfo] = useState<Record<string, { icon: string; desc: string; color: string }>>(DEFAULT_CATEGORY_INFO);
  const [categoryOrder, setCategoryOrder] = useState<string[]>([]);
  // Tên các danh mục đang ẩn (để khách không thấy, admin/chủ shop xem kiểm tra vẫn thấy).
  const [hiddenCategories, setHiddenCategories] = useState<string[]>([]);
  const isOwner = user?.role === 'subadmin' && user.shop_slug === shopSlug;

  useEffect(() => {
    const load = async () => {
      if (!shopSlug || RESERVED_SLUGS.includes(shopSlug)) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      try {
        const userSnap = await getDocs(
          query(collection(db, 'users'), where('shop_slug', '==', shopSlug), where('role', '==', 'subadmin'))
        );
        if (userSnap.empty) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        const owner = { id: userSnap.docs[0].id, ...userSnap.docs[0].data() } as User;
        setShop(owner);

        const prodSnap = await getDocs(collection(db, 'products'));
        const all = prodSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Product[];
        const mine = all
          .filter((p) => p.shop_slug === shopSlug)
          // Sản phẩm đang ẩn thì khách không thấy, chỉ admin phụ
          // chủ shop mới thấy để kiểm tra.
          .filter((p) => isOwner || !p.is_hidden)
          // Chuẩn hóa giá: sản phẩm nào thiếu giá thì về 0 thay
          // vì để undefined làm crash trang. Không ghi gì về
          // Firestore hay localStorage ở đây, chỉ chuẩn hóa lúc
          // hiển thị để admin phụ vào sửa giá sau được.
          .map((p) => ({
            ...p,
            price_public: Number((p as any).price_public) || 0,
            price_ctv: Number((p as any).price_ctv) || 0,
            variants: (p.variants || []).map((v: any) => ({
              ...v,
              price_public: Number(v.price_public) || 0,
              price_ctv: Number(v.price_ctv) || 0,
            })),
          }))
          .sort((a, b) => {
            if (b.is_hot === a.is_hot) return (a.sort_order || 0) - (b.sort_order || 0);
            return b.is_hot ? 1 : -1;
          });
        setProducts(mine);

        // Danh mục: shop phụ dùng danh mục riêng nếu đã lưu cài
        // đặt riêng, chưa lưu thì dùng danh mục của shop chính.
        let shopCats: Category[] | undefined;
        const shopSettings = await getShopSettings(shopSlug);
        if (shopSettings?.categories?.length) shopCats = shopSettings.categories;
        if (!shopCats) {
          const settingsSnap = await getDoc(doc(db, 'app_settings', '1'));
          if (settingsSnap.exists() && settingsSnap.data().categories?.length > 0) {
            shopCats = settingsSnap.data().categories;
          }
        }
        if (shopCats && shopCats.length > 0) {
          const cats: Category[] = shopCats;
          const sorted = [...cats].sort((a, b) => a.sort_order - b.sort_order);
          const infoMap: Record<string, { icon: string; desc: string; color: string }> = {};
          const orderArr: string[] = [];
          sorted.forEach((cat) => {
            infoMap[cat.name] = { icon: cat.icon, desc: cat.desc, color: cat.color };
            orderArr.push(cat.name);
          });
          setCategoryInfo(infoMap);
          setCategoryOrder(orderArr);
          setHiddenCategories(sorted.filter((c) => c.is_hidden).map((c) => c.name));
        }
      } catch (err: any) {
        console.error('Error loading shop:', err);
        // Trước đây lỗi tải (mạng, quyền Firestore, thiếu index)
        // không đặt cờ notFound, lại thêm chỗ render dùng trực
        // tiếp p.name/p.category nên 1 sản phẩm thiếu field là cả
        // trang crash trắng. Giờ lỗi nào cũng hiện thành thông báo
        // rõ ràng, không bao giờ để trang trắng.
        setLoadError(err?.message || 'Không tải được shop.');
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [shopSlug, isOwner]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mb-6" />
        <p className="text-gray-400 font-cute text-2xl">Đang tải shop...</p>
      </div>
    );
  }

  if (notFound || !shop) {
    return (
      <div className="text-center py-32 bg-white rounded-[40px] border-2 border-dashed border-gray-100">
        <div className="text-6xl mb-6">🏜️</div>
        <h3 className="text-2xl font-cute font-bold text-gray-800 mb-2">Không mở được shop mang mã “{shopSlug}”</h3>
        <p className="text-gray-400">
          {loadError
            ? `Lỗi tải shop: ${loadError} — thử tải lại trang, hoặc kiểm tra lại link shop.`
            : 'Kiểm tra lại link shop bạn nhận được nhé.'}
        </p>
        <button
          onClick={() => window.location.reload()}
          className="mt-6 mr-4 bg-primary text-white px-6 py-3 rounded-2xl font-bold shadow-md"
        >
          🔄 Tải lại trang
        </button>
        <Link to="/" className="mt-6 inline-block text-primary font-bold hover:underline">
          Về trang chủ chính
        </Link>
      </div>
    );
  }

  const q = searchQuery.toLowerCase().trim();
  // Sản phẩm chưa gán danh mục (category trống) thì KHÔNG hiện
  // ngoài trang shop nữa. Trước đây nhóm sản phẩm theo
  // `product.category || 'Khác'` nên 1 sản phẩm không có danh
  // mục tự lòi ra thành mục "Khác" — mà "Khác" không phải danh
  // mục trong Cài đặt nên nhìn rất lạc lõng. Sản phẩm đó vẫn còn
  // trong dữ liệu và vẫn thấy ở tab Sản phẩm trong trang quản
  // lý, muốn hiện lại thì vào đó gán danh mục thật cho nó, còn
  // muốn xóa hẳn thì bấm Xóa nó ở đó.
  const filtered = products.filter((p) => {
    if (!(p.category || '').trim()) return false;
    // Sản phẩm thuộc danh mục đang ẩn thì khách không thấy;
    // chỉ admin (hoặc chủ shop phụ này) xem để kiểm tra mới thấy.
    if (!(user?.role === 'admin' || isOwner) && hiddenCategories.includes(p.category || '')) return false;
    if (!q) return true;
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.notes || '').toLowerCase().includes(q)
    );
  });
  return (
    <div className="w-full flex flex-col items-center animate-fade-in">
      <div className="w-full max-w-6xl px-4 pt-6 pb-4 flex flex-col md:flex-row md:items-center gap-4">
        <div>
          {/* Dòng giới thiệu "Trang sản phẩm riêng..." đã bỏ theo
              yêu cầu: chỉ còn tên shop, gọn và chuyên nghiệp hơn. */}
          <h2 className="text-3xl font-cute font-bold text-gray-900 flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-500 via-fuchsia-500 to-violet-500 flex items-center justify-center shadow-md shadow-pink-200 shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9l1.5-4.5A2 2 0 0 1 6.4 3h11.2a2 2 0 0 1 1.9 1.5L21 9" />
                <path d="M3 9h18" />
                <path d="M5 9v11h14V9" />
                <path d="M9 20v-6h6v6" />
              </svg>
            </span>
            {shop.shop_name || 'Shop'}
          </h2>
        </div>
        <div className="md:ml-auto flex gap-2">
          {isOwner && (
            <Link
              to={`/${shopSlug}/admin`}
              className="bg-primary hover:bg-pink-600 text-white px-5 py-2.5 rounded-2xl text-sm font-bold shadow-md"
            >
              ⚙️ Quản lý shop
            </Link>
          )}
          {/* Không thêm nút Đăng nhập ở đây nữa: header chung của
              web đã có sẵn 1 nút Đăng nhập góc trên bên phải rồi,
              thêm nữa thành 2 nút trùng nhau. Admin phụ bấm nút
              trên header là vào trang đăng nhập, đăng nhập xong
              vẫn tự về trang quản lý của shop mình như cũ. */}
        </div>
      </div>

      <div className="w-full max-w-6xl px-4 pb-4">
        <form
          className="relative group"
          onSubmit={(e) => {
            e.preventDefault();
            // Bấm Tìm kiếm thì cuộn xuống danh sách sản phẩm đã lọc.
            document
              .getElementById('category-section-0')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        >
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <span className="text-xl group-focus-within:scale-110 transition-transform">🔍</span>
          </div>
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm sản phẩm trong shop này..."
            className="w-full pl-12 pr-32 py-3.5 rounded-2xl border-2 border-pink-200 bg-white text-base font-medium placeholder:text-gray-300 shadow-md shadow-pink-100/60 focus:border-pink-400 focus:ring-4 focus:ring-pink-100 focus:outline-none transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 -translate-y-1/2 right-32 text-gray-400 hover:text-primary transition-colors"
            >
              <span className="text-lg">✕</span>
            </button>
          )}
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 via-fuchsia-500 to-violet-500 text-white text-sm font-bold shadow-md hover:shadow-lg transition-all"
          >
            Tìm kiếm
          </button>
        </form>
      </div>

      {/* Banner đầu trang: 2 banner dọc 2 bên + slide chính giữa */}
      <div className="w-full max-w-6xl px-4 mb-8">
        <HomeBanner products={products} user={user} shopSlug={shopSlug} />
      </div>

      <div className="w-full max-w-6xl px-4 space-y-20 pb-20">
        {filtered.length === 0 ? (
          <div className="text-center py-32 bg-white rounded-[40px] border-2 border-dashed border-gray-100">
            <div className="text-6xl mb-6">🏜️</div>
            <h3 className="text-2xl font-cute font-bold text-gray-800 mb-2">Shop này chưa có sản phẩm nào</h3>
            <p className="text-gray-400">Thử tìm kiếm với từ khóa khác xem sao nhé!</p>
          </div>
        ) : (
          <ShopProductGrid
            products={filtered}
            user={user}
            shopSlug={shopSlug}
            categoryInfo={categoryInfo}
            categoryOrder={categoryOrder}
            hiddenCategories={hiddenCategories}
          />
        )}
      </div>

      {/* Đánh giá khách hàng + Tại sao chọn shop */}
      <div className="w-full max-w-6xl px-4 pb-20">
        <ShopBottomSections />
      </div>
    </div>
  );
};

export default ShopPage;
