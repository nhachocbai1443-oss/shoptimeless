import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';
import { Product, User } from '../types';
import {
  ProductGroup,
  getProductGroup,
  displayPriceOf,
  defaultProduct,
} from '../utils/productGroups';

interface Props {
  user: User | null;
}

// Trang chọn gói của 1 app: từ thẻ app ở trang chủ / shop phụ
// bấm "Chọn gói" thì sang đây. Chỉ có chọn loại gói + thời hạn
// rồi "Mua ngay" sang thẳng trang thanh toán — KHÔNG giỏ hàng,
// KHÔNG sao / lượt bán / flash sale.
// Mỗi gói vẫn là 1 sản phẩm như cũ (không đổi dữ liệu, không đổi
// cách quản trị): trang này chỉ gom các gói cùng app lại để khách
// chọn, rồi mua đúng sản phẩm của gói đã chọn.
const ProductDetailPage: React.FC<Props> = ({ user }) => {
  const { productId, shopSlug } = useParams<{ productId: string; shopSlug?: string }>();
  const navigate = useNavigate();
  const [group, setGroup] = useState<ProductGroup | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // Loại gói + thời hạn đang chọn (2 chiều chọn của trang này,
  // tương ứng field form + package của từng sản phẩm trong nhóm).
  const [selectedForm, setSelectedForm] = useState('');
  const [selectedPackage, setSelectedPackage] = useState('');

  const isOwner =
    !!shopSlug && user?.role === 'subadmin' && user.shop_slug === shopSlug;
  const homePath = shopSlug ? `/${shopSlug}` : '/';

  useEffect(() => {
    // Sang trang mới thì về đầu trang (đang cuộn ở lưới sản phẩm
    // mà sang đây mà giữ nguyên vị trí cuộn thì khách thấy giữa
    // trang chi tiết, rất khó hiểu).
    window.scrollTo(0, 0);
    const load = async () => {
      setLoading(true);
      setNotFound(false);
      try {
        if (!productId) {
          setNotFound(true);
          return;
        }
        // Lấy toàn bộ không orderBy để thấy đủ cả sản phẩm thiếu
        // field sort_order (giống cách AdminDashboard tải sau vụ
        // lệch 3 sản phẩm ở shop timelesslien).
        const snap = await getDocs(collection(db, 'products'));
        const all = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Product[];
        const product = all.find((p) => p.id === productId);
        if (!product) {
          setNotFound(true);
          return;
        }
        // Sản phẩm phải đúng shop của link đang mở (chính / phụ).
        const productShop = (product as any).shop_slug || null;
        if (productShop !== (shopSlug || null)) {
          setNotFound(true);
          return;
        }
        // Sản phẩm đang ẩn thì khách và CTV không thấy; chỉ admin
        // chính và admin phụ chủ shop mới xem được để kiểm tra.
        if (product.is_hidden && user?.role !== 'admin' && !isOwner) {
          setNotFound(true);
          return;
        }
        const g = getProductGroup(all, product);
        if (!g) {
          setNotFound(true);
          return;
        }
        setGroup(g);
        // Mặc định chọn gói rẻ nhất (khớp với "từ Xđ" trên thẻ
        // app), rẻ ngang nhau thì lấy gói xếp đầu trong nhóm.
        const def = defaultProduct(g, user);
        setSelectedForm(def.form || '');
        setSelectedPackage(def.package || '');
      } catch (err) {
        console.error('Error loading product:', err);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };
    load();
    // Chỉ tải lại khi đổi sản phẩm / đổi shop (không tải lại khi
    // user đổi, vì App tự làm mới session username liên tục).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, shopSlug]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mb-6" />
        <p className="text-gray-400 font-cute text-2xl">Đang tải sản phẩm...</p>
      </div>
    );
  }

  if (notFound || !group) {
    return (
      <div className="text-center py-32 bg-white rounded-[40px] border-2 border-dashed border-gray-100">
        <div className="text-6xl mb-6">🏜️</div>
        <h3 className="text-2xl font-cute font-bold text-gray-800 mb-2">Không mở được sản phẩm này</h3>
        <p className="text-gray-400">Sản phẩm có thể đã bị xóa hoặc ẩn, kiểm tra lại link nhé.</p>
        <Link to={homePath} className="mt-6 inline-block text-primary font-bold hover:underline">
          ← Quay lại cửa hàng
        </Link>
      </div>
    );
  }

  // Các loại gói + thời hạn có trong nhóm (giữ thứ tự xuất hiện).
  const forms: string[] = [];
  const packages: string[] = [];
  for (const p of group.products) {
    if (!forms.includes(p.form || '')) forms.push(p.form || '');
    if (!packages.includes(p.package || '')) packages.push(p.package || '');
  }
  const comboExists = (form: string, pkg: string) =>
    group.products.some((p) => (p.form || '') === form && (p.package || '') === pkg);
  const firstPackageForForm = (form: string) =>
    packages.find((pkg) => comboExists(form, pkg)) ?? packages[0] ?? '';
  const firstFormForPackage = (pkg: string) =>
    forms.find((form) => comboExists(form, pkg)) ?? forms[0] ?? '';

  // Ma trận gói thưa: không phải loại gói nào cũng có đủ mọi thời
  // hạn (vd Capcut: "Acc Cấp (dùng 1 mình)" chỉ có 1 tháng, "Acc
  // cấp sẵn" chỉ có 6 tháng). Chọn 1 chiều mà chiều kia không còn
  // gói khớp thì tự chuyển chiều kia sang gói khớp đầu tiên, để
  // lúc nào cũng có đúng 1 sản phẩm đang chọn.
  const handleSelectForm = (form: string) => {
    setSelectedForm(form);
    if (!comboExists(form, selectedPackage)) {
      setSelectedPackage(firstPackageForForm(form));
    }
  };
  const handleSelectPackage = (pkg: string) => {
    setSelectedPackage(pkg);
    if (!comboExists(selectedForm, pkg)) {
      setSelectedForm(firstFormForPackage(pkg));
    }
  };

  const selected =
    group.products.find(
      (p) => (p.form || '') === selectedForm && (p.package || '') === selectedPackage
    ) || defaultProduct(group, user);
  const price = displayPriceOf(user, selected);
  const inStock = selected.in_stock !== false;
  const isCTV = user?.role === 'ctv';
  const image =
    selected.image_url ||
    group.products.find((p) => p.image_url)?.image_url ||
    '';

  const pillClass = (active: boolean, disabled: boolean) =>
    `px-4 py-2.5 rounded-2xl text-sm font-bold border-2 transition-all ${
      active
        ? 'border-primary bg-primary text-white shadow-md shadow-primary/20'
        : disabled
          ? 'border-gray-100 bg-gray-50 text-gray-300 cursor-not-allowed'
          : 'border-gray-100 bg-white text-gray-700 hover:border-primary/50'
    }`;

  return (
    <div className="w-full flex flex-col items-center py-6 animate-fade-in">
      <div className="w-full max-w-5xl px-4">
        <Link
          to={homePath}
          className="inline-flex items-center gap-2 text-gray-500 hover:text-primary font-bold text-sm mb-6 transition-colors"
        >
          ← Quay lại cửa hàng
        </Link>

        <div className="bg-white rounded-[40px] border border-slate-100 shadow-xl overflow-hidden">
          <div className="grid md:grid-cols-2 gap-0">
            {/* Ảnh app */}
            <div className="relative bg-white flex items-center justify-center p-8 min-h-[280px]">
              {image ? (
                <img
                  src={image}
                  alt={group.baseName}
                  className="max-w-full max-h-80 object-contain"
                />
              ) : (
                <div className="text-8xl">📦</div>
              )}
              {selected.is_hot && (
                <span className="absolute top-4 left-4 bg-red-500 text-white text-xs font-black px-3 py-1.5 rounded-full shadow-md">
                  🔥 HOT
                </span>
              )}
              {Number(selected.discount_percent) > 0 && (
                <span className="absolute top-4 right-4 bg-pink-500 text-white text-xs font-black px-3 py-1.5 rounded-full shadow-md">
                  -{selected.discount_percent}%
                </span>
              )}
            </div>

            {/* Chọn gói + giá + mua ngay */}
            <div className="p-6 md:p-8 flex flex-col gap-5">
              <div>
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-pink-50 text-primary text-xs font-bold uppercase tracking-wider">
                  📦 {group.category}
                </span>
                <h1 className="text-3xl font-cute font-bold text-gray-900 mt-3 leading-tight">
                  {group.baseName}
                </h1>
                <p className="text-gray-400 text-sm font-medium mt-1">
                  {inStock ? '🟢 Còn hàng' : '⏳ Hết hàng'}
                  {group.products.length > 1
                    ? ` · ${group.products.length} gói để chọn`
                    : ''}
                </p>
              </div>

              {/* Loại gói (field form của sản phẩm) */}
              <div>
                <p className="font-bold text-gray-700 text-sm mb-2">
                  Loại gói:
                </p>
                <div className="flex flex-wrap gap-2">
                  {forms.map((form) => (
                    <button
                      key={form || 'default-form'}
                      type="button"
                      onClick={() => handleSelectForm(form)}
                      className={pillClass(selectedForm === form, false)}
                    >
                      {form || 'Mặc định'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Thời hạn (field package của sản phẩm) */}
              <div>
                <p className="font-bold text-gray-700 text-sm mb-2">
                  Thời hạn:
                </p>
                <div className="flex flex-wrap gap-2">
                  {packages.map((pkg) => {
                    const available = comboExists(selectedForm, pkg);
                    return (
                      <button
                        key={pkg || 'default-package'}
                        type="button"
                        disabled={!available}
                        onClick={() => handleSelectPackage(pkg)}
                        className={pillClass(selectedPackage === pkg, !available)}
                      >
                        {pkg || 'Mặc định'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Giá của gói đang chọn (theo đúng giá CTV nếu là CTV) */}
              <div className="bg-pink-50/50 border border-pink-100 rounded-3xl p-5 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-gray-400 font-bold uppercase tracking-wide">
                    Giá gói đã chọn
                  </p>
                  <p className="text-3xl font-cute font-bold text-gray-900">
                    {(Number(price) || 0).toLocaleString('vi-VN')}đ
                  </p>
                  {isCTV && (
                    <p className="text-[11px] text-green-500 font-black uppercase tracking-tighter mt-1">
                      Ưu đãi CTV
                    </p>
                  )}
                </div>
                <div className="text-right text-xs text-gray-400 font-medium leading-relaxed">
                  <p>{selectedForm || 'Mặc định'}</p>
                  <p>{selectedPackage || 'Mặc định'}</p>
                </div>
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={() => navigate(`/checkout/${selected.id}`)}
                className={`w-full py-4 rounded-2xl text-base font-bold transition-all flex items-center justify-center gap-2 ${
                  inStock
                    ? 'bg-primary hover:bg-pink-600 text-white shadow-lg shadow-primary/30 hover:-translate-y-0.5 active:scale-95'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                }`}
              >
                {inStock ? (
                  <>
                    <span>🛒</span> Mua ngay
                  </>
                ) : (
                  <>
                    <span>⏳</span> Hết hàng
                  </>
                )}
              </button>
              {selected.variants && selected.variants.length > 0 && (
                <p className="text-xs text-gray-400 text-center -mt-2">
                  Gói này còn hình thức khác, bạn chọn tiếp ở trang thanh toán nhé.
                </p>
              )}

              {/* Ghi chú của gói đang chọn (nếu có) */}
              {selected.notes && (
                <div className="bg-gray-50 border border-gray-100 rounded-3xl p-5">
                  <p className="font-bold text-gray-700 text-sm mb-2">📝 Ghi chú</p>
                  <p className="text-sm text-gray-600 whitespace-pre-wrap font-medium leading-relaxed">
                    {selected.notes}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductDetailPage;
