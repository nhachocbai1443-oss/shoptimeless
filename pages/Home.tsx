import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { collection, getDocs, query, orderBy, doc, getDoc } from 'firebase/firestore';
import { Product, User, Category } from '../types';
import ShopProductGrid from '../components/ShopProductGrid';
import ShopBottomSections from '../components/ShopBottomSections';
import HomeBanner from '../components/HomeBanner';

interface Props {
  user: User | null;
}

// Danh mục mặc định (fallback khi Firestore chưa có dữ liệu)
const DEFAULT_CATEGORY_INFO: Record<string, { icon: string, desc: string, color: string }> = {
  'Học Tập – Công việc – Đồ họa': { icon: '🎓', desc: 'Học tập / làm việc hiệu quả hơn với các tài khoản bản quyền.', color: 'from-blue-500 to-indigo-600' },
  'CÔNG CỤ': { icon: '🛠️', desc: 'Các công cụ hỗ trợ đắc lực cho mọi nhu cầu.', color: 'from-orange-400 to-red-500' },
  'TÀI KHOẢN AI': { icon: '🤖', desc: 'Các công cụ AI mạnh mẽ nhất hiện nay với giá ưu đãi ...', color: 'from-emerald-400 to-teal-600' },
  'GIẢI TRÍ NGHE NHẠC': { icon: '🎵', desc: 'Giải trí thả ga, không lo về giá...', color: 'from-purple-500 to-pink-600' }
};

const Home: React.FC<Props> = ({ user }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [ctvContent, setCtvContent] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Danh mục động từ Firestore
  const [categoryInfo, setCategoryInfo] = useState<Record<string, { icon: string, desc: string, color: string }>>(DEFAULT_CATEGORY_INFO);
  // Thứ tự danh mục (để sắp xếp đúng)
  const [categoryOrder, setCategoryOrder] = useState<string[]>([]);
  // Tên các danh mục đang ẩn (để khách không thấy, admin xem kiểm tra vẫn thấy).
  const [hiddenCategories, setHiddenCategories] = useState<string[]>([]);

  const fetchProducts = async () => {
    try {
      const q = query(
        collection(db, 'products'),
        orderBy('sort_order', 'asc')
      );
      const querySnapshot = await getDocs(q);
      const data = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as any[];
      // Trang chủ chính CHỈ hiện sản phẩm của shop chính (không
      // gắn mã shop). Trước đây không lọc nên sản phẩm shop phụ
      // (đã sao chép từ chính sang) cũng hiện ở đây, làm mỗi sản
      // phẩm xuất hiện 2 lần và số items tăng gấp đôi (22 -> 44).
      const mains = data.filter((p: any) => !p.shop_slug);
      const sorted = mains.sort((a: any, b: any) => {
        if (b.is_hot === a.is_hot) return (a.sort_order || 0) - (b.sort_order || 0);
        return b.is_hot ? 1 : -1;
      });
      setProducts(sorted || []);
    } catch (err: any) {
      console.error('Error fetching products:', err);
      try {
        const fallbackSnap = await getDocs(collection(db, 'products'));
        const fallbackData = fallbackSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })) as any[];
        setProducts((fallbackData || []).filter((p: any) => !p.shop_slug));
      } catch (fallbackErr) {
        console.error('Fallback fetch also failed:', fallbackErr);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const docRef = doc(db, 'app_settings', '1');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();

        // Load nội dung CTV
        if (user?.role === 'ctv') {
          setCtvContent(data.ctv_page_content || '');
        }

        // Load danh mục động
        if (data.categories && data.categories.length > 0) {
          const cats: Category[] = data.categories;
          const sorted = [...cats].sort((a, b) => a.sort_order - b.sort_order);
          const infoMap: Record<string, { icon: string, desc: string, color: string }> = {};
          const orderArr: string[] = [];
          sorted.forEach(cat => {
            infoMap[cat.name] = { icon: cat.icon, desc: cat.desc, color: cat.color };
            orderArr.push(cat.name);
          });
          setCategoryInfo(infoMap);
          setCategoryOrder(orderArr);
          setHiddenCategories(sorted.filter((c) => c.is_hidden).map((c) => c.name));
        }
      }
    } catch (err) {
      console.error('Error fetching settings:', err);
    }
  };

  useEffect(() => {
    fetchProducts();
    fetchSettings();
  }, [user]);

  const removeAccents = (str: string) => {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  };

  const filteredProducts = products.filter(p => {
    // Phòng hờ: dù fetch có lọt sản phẩm shop phụ vào thì trang
    // chủ chính cũng không hiện nó, chỉ hiện sản phẩm chính.
    if ((p as any).shop_slug) return false;
    // Sản phẩm đang ẩn thì khách và CTV không thấy ở trang chủ;
    // chỉ admin (đang xem để kiểm tra) mới thấy.
    if (user?.role !== 'admin' && p.is_hidden) return false;
    // Sản phẩm thuộc danh mục đang ẩn cũng vậy (theo công tắc
    // ẩn/hiện trong Quản lý danh mục).
    if (user?.role !== 'admin' && hiddenCategories.includes(p.category || '')) return false;
    const q = removeAccents(searchQuery.toLowerCase().trim());
    if (!q) return true;
    const name = removeAccents((p.name || '').toLowerCase());
    const category = removeAccents((p.category || '').toLowerCase());
    const notes = removeAccents((p.notes || '').toLowerCase());
    const form = removeAccents((p.form || '').toLowerCase());
    const pkg = removeAccents((p.package || '').toLowerCase());
    return name.includes(q) || category.includes(q) || notes.includes(q) || form.includes(q) || pkg.includes(q);
  });

  return (
    <div className="w-full flex flex-col items-center py-6 animate-fade-in bg-transparent min-h-screen">
      {/* Compact Header Section */}
      <div className="w-full max-w-6xl px-4 mb-8 flex flex-col md:flex-row items-center justify-between gap-6 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-white shadow-lg shadow-primary/20">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2l2.4 7.2H22l-6 4.4 2.3 7.4-6.3-4.6-6.3 4.6L8 13.6 2 9.2h7.6z" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-cute font-bold text-gray-900 leading-none">
              Studytimeless <span className="text-primary">Shop</span>
            </h1>
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">
              Premium Marketplace
            </p>
          </div>
        </div>

        {/* Integrated Search Bar */}
        <form
          className="w-full max-w-xl relative group"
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
            type="text"
            placeholder="Tìm sản phẩm nhanh..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-12 pr-32 py-3.5 bg-white border-2 border-pink-200 rounded-2xl shadow-md shadow-pink-100/60 focus:border-pink-400 focus:ring-4 focus:ring-pink-100 focus:outline-none transition-all text-base font-medium placeholder:text-gray-300"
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

      {/* CTV Notification Area */}
      {user?.role === 'ctv' && (
        <div className="w-full max-w-6xl px-4 mb-10 flex flex-col gap-3">
          <div className="bg-green-50 border border-green-100 text-green-700 px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm w-fit">
            <span className="text-base">🌟</span>
            <span>Chế độ: <span className="uppercase">Cộng tác viên</span></span>
          </div>
          {ctvContent && (
            <div className="bg-white border border-green-100 p-4 rounded-2xl text-left shadow-sm relative overflow-hidden max-w-2xl">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-green-600">📢</span>
                <h4 className="font-cute font-bold text-green-600 text-sm">Thông báo CTV</h4>
              </div>
              <div className="text-gray-600 text-xs whitespace-pre-wrap font-medium leading-relaxed">
                {ctvContent}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Banner đầu trang: 2 banner dọc 2 bên + slide chính giữa */}
      <div className="w-full max-w-6xl px-4 mb-8">
        <HomeBanner products={products} user={user} />
      </div>

      {/* Product Table Section */}
      <div className="w-full max-w-6xl px-4 space-y-20 pb-20">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-32">
            <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mb-6"></div>
            <p className="text-gray-400 font-cute text-2xl">Đang tải bảng giá...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-32 bg-white rounded-[40px] border-2 border-dashed border-gray-100">
            <div className="text-6xl mb-6">🏜️</div>
            <h3 className="text-2xl font-cute font-bold text-gray-800 mb-2">Không tìm thấy sản phẩm</h3>
            <p className="text-gray-400">Thử tìm kiếm với từ khóa khác xem sao nhé!</p>
            <button 
              onClick={() => setSearchQuery('')}
              className="mt-6 text-primary font-bold hover:underline"
            >
              Xem tất cả sản phẩm
            </button>
          </div>
        ) : (
          <ShopProductGrid
            products={filteredProducts}
            user={user}
            shopSlug={null}
            categoryInfo={categoryInfo}
            categoryOrder={categoryOrder}
            hiddenCategories={hiddenCategories}
          />
        )}
      </div>

      {/* Đánh giá khách hàng + Tại sao chọn shop */}
      <div className="w-full max-w-6xl px-4">
        <ShopBottomSections />
      </div>

      {/* Contact Section */}
      <div className="mt-16 bg-white/80 backdrop-blur-sm border border-pink-100 p-8 rounded-[40px] shadow-xl max-w-xl w-full mx-4 text-center">
        <h3 className="text-2xl font-cute font-bold text-primary mb-4">Liên hệ hỗ trợ 💖</h3>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
          <a 
            href="https://zalo.me/0528173022" 
            target="_blank" 
            rel="noreferrer"
            className="flex items-center gap-3 bg-blue-50 text-blue-600 px-6 py-3 rounded-2xl hover:bg-blue-100 transition-all font-bold border border-blue-100 shadow-sm"
          >
            <span className="text-2xl">💬</span>
            Zalo: 0528.173.022
          </a>
          <div className="text-gray-400 font-medium hidden sm:block">|</div>
          <div className="flex items-center gap-3 text-pink-500 font-bold">
            <span className="text-2xl">👑</span>
            Admin: Thúy Mai
          </div>
        </div>
        <p className="mt-6 text-xs text-gray-400 italic">
          * Vui lòng liên hệ Zalo để được hỗ trợ nhanh nhất sau khi mua hàng.
        </p>
      </div>
    </div>
  );
};

export default Home;
