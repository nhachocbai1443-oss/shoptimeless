import { Product, User } from '../types';

// Gom các sản phẩm cùng 1 app thành 1 nhóm để trang khách hiện
// gọn thành 1 thẻ app + nút "Chọn gói", thay vì mỗi gói 1 hàng
// dài dằng dặc như bảng cũ (1 danh mục 23 dòng, khách so giá
// các gói của cùng 1 app rất khó). Trang quản trị vẫn dùng bảng
// cũ theo từng sản phẩm, không đổi.

// Tách tên app khỏi hậu tố thời hạn ở cuối tên sản phẩm:
// "Capcut Pro 1T" -> "Capcut Pro", "Canva Pro 1 năm" -> "Canva Pro",
// "Chat GPT Plus 1T" -> "Chat GPT Plus", "Grok Super 3T" -> "Grok Super".
// Tên không có hậu tố thời hạn (vd "HMA VPN") thì giữ nguyên,
// nhóm đó chỉ có 1 sản phẩm và vẫn hiện nút "Mua ngay" như cũ.
// Bản sao "(Bản sao)" KHÔNG tách: tên kết thúc bằng "(Bản sao)"
// không khớp hậu tố thời hạn nên tự thành nhóm riêng 1 sản phẩm,
// vẫn mua được thẳng, khỏi bị chìm trong nhóm gốc mà không chọn
// được (vì trùng loại gói + thời hạn với bản gốc).
const DURATION_SUFFIX = /\s*\d+\s*(t|d|tháng|năm|tuần|ngày)\s*$/i;

export function baseAppName(name: string): string {
  const base = (name || '').replace(DURATION_SUFFIX, '').trim();
  return base || (name || '').trim();
}

export interface ProductGroup {
  // Mã nhóm: shop + danh mục + tên app. Nhóm không bao giờ trộn
  // sản phẩm của 2 shop hay 2 danh mục khác nhau.
  key: string;
  baseName: string;
  category: string;
  shopSlug: string | null;
  // Sản phẩm trong nhóm, xếp HOT trước rồi sort_order như bảng
  // cũ (để thứ tự gói trong trang chi tiết khớp thứ tự cũ).
  products: Product[];
}

export function groupProducts(products: Product[]): ProductGroup[] {
  const groups: ProductGroup[] = [];
  const byKey = new Map<string, ProductGroup>();
  for (const p of products) {
    const baseName = baseAppName(p.name || '');
    const category = p.category || 'Khác';
    const shopSlug = (p as any).shop_slug || null;
    const key = `${shopSlug || 'main'}|||${category}|||${baseName}`;
    let g = byKey.get(key);
    if (!g) {
      g = { key, baseName, category, shopSlug, products: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    g.products.push(p);
  }
  for (const g of groups) {
    g.products.sort((a, b) => {
      if (b.is_hot === a.is_hot) return (a.sort_order || 0) - (b.sort_order || 0);
      return b.is_hot ? 1 : -1;
    });
  }
  return groups;
}

// Tìm nhóm chứa 1 sản phẩm (dùng cho trang chi tiết: mở từ 1
// gói bất kỳ cũng thấy đủ các gói khác của cùng app đó).
export function getProductGroup(
  allProducts: Product[],
  product: Product
): ProductGroup | null {
  const baseName = baseAppName(product.name || '');
  const category = product.category || 'Khác';
  const shopSlug = (product as any).shop_slug || null;
  const members = allProducts.filter(
    (p) =>
      baseAppName(p.name || '') === baseName &&
      (p.category || 'Khác') === category &&
      ((p as any).shop_slug || null) === shopSlug
  );
  if (members.length === 0) return null;
  const groups = groupProducts(members);
  return groups[0] || null;
}

// Giá hiển thị của 1 sản phẩm (hoặc 1 biến thể) theo đúng luật 2
// luồng giá CTV đang dùng ở ProductTable và CheckoutPage:
// ctvtime -> ctvtime > ctv > public; CTV phụ -> price_ctv_sub >
// public (không rơi về giá CTV của chính); CTV chính -> ctv >
// public; khách -> public. Thiếu giá nào thì rơi về giá còn lại,
// cuối cùng là 0, không bao giờ trả undefined.
export function displayPrice(
  user: User | null,
  price_public: number,
  price_ctv: number,
  price_ctvtime?: number,
  price_ctv_sub?: number
): number {
  const pub = Number(price_public) || 0;
  const ctv = Number(price_ctv) || 0;
  const ctvtime = Number(price_ctvtime) || 0;
  const ctvSub = Number(price_ctv_sub) || 0;
  const isCTV = user?.role === 'ctv';
  const isCtvtime = isCTV && !user?.shop_slug && user?.username === 'ctvtime';
  const isSubCtv = isCTV && !!user?.shop_slug;
  if (isCtvtime) {
    return ctvtime > 0 ? ctvtime : ctv > 0 ? ctv : pub;
  }
  if (isSubCtv) {
    return ctvSub > 0 ? ctvSub : pub;
  }
  if (isCTV) {
    return ctv > 0 ? ctv : pub;
  }
  return pub;
}

// Giá hiển thị của 1 sản phẩm (tiện gọi từ thẻ app / trang chi
// tiết, khỏi truyền 4 số lẻ từng lần). Biến thể chưa có giá CTV
// phụ riêng thì dùng giá CTV phụ chung của sản phẩm, giống bảng cũ.
export function displayPriceOf(
  user: User | null,
  product: Product,
  variant?: { price_public: number; price_ctv: number; price_ctvtime?: number; price_ctv_sub?: number }
): number {
  if (!variant) {
    return displayPrice(
      user,
      product.price_public,
      product.price_ctv,
      product.price_ctvtime,
      product.price_ctv_sub
    );
  }
  return displayPrice(
    user,
    variant.price_public,
    variant.price_ctv,
    variant.price_ctvtime,
    variant.price_ctv_sub ?? product.price_ctv_sub
  );
}

// Giá thấp nhất trong nhóm theo vai trò người xem (thẻ app hiện
// "từ Xđ"). Sản phẩm nào thiếu giá thì tính là 0 rồi vẫn lấy min
// theo đúng giá hiển thị, giống cách bảng cũ hiện từng giá.
export function groupMinPrice(group: ProductGroup, user: User | null): number {
  let min = Infinity;
  for (const p of group.products) {
    const price = displayPriceOf(user, p);
    if (price < min) min = price;
  }
  return min === Infinity ? 0 : min;
}

// Gói mặc định khi mở trang chi tiết: gói rẻ nhất theo vai trò
// người xem (khớp với "từ Xđ" trên thẻ app), rẻ ngang nhau thì
// lấy gói xếp đầu trong nhóm.
export function defaultProduct(group: ProductGroup, user: User | null): Product {
  let best = group.products[0];
  let bestPrice = displayPriceOf(user, best);
  for (const p of group.products) {
    const price = displayPriceOf(user, p);
    if (price < bestPrice) {
      best = p;
      bestPrice = price;
    }
  }
  return best;
}

// Nhóm còn hàng khi còn ít nhất 1 gói còn hàng (in_stock khác
// false). Hết sạch thì nút mua hiện "Hết hàng" và không bấm được.
export function groupInStock(group: ProductGroup): boolean {
  return group.products.some((p) => p.in_stock !== false);
}
