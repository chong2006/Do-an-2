/* ===== FILE DÙNG CHUNG: dữ liệu localStorage + hành vi header + tồn kho/giỏ hàng =====
   Mọi trang (trangchu, taikhoan, sanpham, giohang...) đều nhúng file này trước file JS riêng của trang. */

/* ===== KHỐI 1: TÊN KHÓA LOCALSTORAGE (mỗi khóa = 1 bảng CSDL) ===== */
const KEY = {
  products: "qs_products", categories: "qs_categories", brands: "qs_brands",
  cart: "qs_cart", users: "qs_users", orders: "qs_orders", contacts: "qs_contacts",
  currentUser: "qs_currentUser",  // id của người đang đăng nhập
  version: "qs_version"           // số phiên bản cấu trúc dữ liệu (xem KHỐI 7B: migrateData)
};

/* ===== KHỐI 2: HÀM ĐỌC / GHI ===== */
// Đọc dữ liệu an toàn (BUG-06): JSON hỏng hoặc không phải danh sách -> trả [] thay vì làm sập trang;
// bản ghi thiếu trường bắt buộc (VD: sản phẩm không có giá) bị bỏ qua, các bản ghi còn lại vẫn dùng được
const isText = function (v) { return typeof v === "string"; };
function recordCheck(key) {
  if (key === KEY.products) return function (r) { return r && isText(r.id) && isText(r.name) && Number.isFinite(r.price); };
  if (key === KEY.categories || key === KEY.brands) return function (r) { return r && isText(r.id) && isText(r.name); };
  if (key === KEY.users) return function (r) { return r && isText(r.id) && isText(r.fullName) && isText(r.email) && isText(r.password); };
  if (key === KEY.orders) return function (r) { return r && isText(r.id) && Array.isArray(r.items); };
  if (key === KEY.contacts) return function (r) { return r && typeof r === "object"; };
  if (key.indexOf(KEY.cart) === 0) return function (r) { return r && isText(r.productId) && Number.isFinite(r.qty); };
  return null;
}
function getData(key) {
  let list;
  try { list = JSON.parse(localStorage.getItem(key)); } catch (e) { return []; }
  if (!Array.isArray(list)) return [];
  const check = recordCheck(key);
  return check ? list.filter(check) : list;
}
// Khóa nào bị hỏng (không đọc được hoặc không phải danh sách) thì xóa đi để dữ liệu mẫu được nạp lại
function repairData() {
  [KEY.products, KEY.categories, KEY.brands, KEY.users, KEY.orders, KEY.contacts].forEach(function (k) {
    const raw = localStorage.getItem(k);
    if (raw === null) return;
    let good = false;
    try { good = Array.isArray(JSON.parse(raw)); } catch (e) { good = false; }
    if (!good) { console.warn("Dữ liệu " + k + " bị hỏng, đã đặt lại."); localStorage.removeItem(k); }
  });
}
function setData(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

/* ===== KHỐI 3: DỮ LIỆU MẪU DÙNG CHUNG (chỉ nạp khi chưa có) ===== */
function initShared() {
  if (!localStorage.getItem(KEY.categories)) setData(KEY.categories, [
    { id: "cat1", name: "Quạt đứng" }, { id: "cat2", name: "Quạt treo tường" },
    { id: "cat3", name: "Quạt hộp" }, { id: "cat4", name: "Quạt điều hòa" },
    { id: "cat5", name: "Quạt công nghiệp" }, { id: "cat6", name: "Quạt trần" }
  ]);
  if (!localStorage.getItem(KEY.cart)) setData(KEY.cart, []);
  // Tài khoản quản trị mẫu (actor thứ 3: Quản trị viên)
  if (!localStorage.getItem(KEY.users)) setData(KEY.users, [
    { id: "u0", fullName: "Quản trị viên", email: "admin@quatshop.vn", phone: "0903000000",
      address: "Hưng Yên", password: "admin123", role: "admin" }
  ]);
}

/* ===== KHỐI 4: NGƯỜI DÙNG ĐANG ĐĂNG NHẬP + PHIÊN ĐĂNG NHẬP (W-03) =====
   - Mặc định phiên nằm trong sessionStorage: đóng tab / trình duyệt là tự đăng xuất (an toàn khi dùng chung máy).
   - Tick "Ghi nhớ đăng nhập" thì phiên nằm trong localStorage: còn mãi cho tới khi bấm Đăng xuất. */
function storageGet(store, key) { try { return store.getItem(key); } catch (e) { return null; } }
function getSessionUserId() {
  return storageGet(sessionStorage, KEY.currentUser) || storageGet(localStorage, KEY.currentUser);
}
function clearSession() {
  try { sessionStorage.removeItem(KEY.currentUser); } catch (e) { /* bỏ qua */ }
  localStorage.removeItem(KEY.currentUser);
}
// Ghi phiên đăng nhập; remember = true thì giữ lâu dài. Giỏ hàng khách vãng lai được gộp vào giỏ của tài khoản
function loginSession(userId, remember) {
  clearSession();
  try { (remember ? localStorage : sessionStorage).setItem(KEY.currentUser, userId); }
  catch (e) { localStorage.setItem(KEY.currentUser, userId); }
  mergeGuestCart(userId);
}
function getCurrentUser() {
  const id = getSessionUserId();
  return getData(KEY.users).find(function (u) { return u.id === id; }) || null;
}
// Chỉ cho phép quay lại các trang nội bộ (tham số ?next=...), tránh chuyển hướng ra trang lạ
function safeNextUrl(raw) {
  return /^(trangchu|sanpham|chitiet|giohang|chonphong|lienhe|gioithieu|taikhoan)\.html(\?[\w=&%.\-]*)?(#[\w\-]*)?$/.test(raw || "") ? raw : "";
}

/* ===== KHỐI 5: HÀNH VI HEADER (mỗi hàm tự kiểm tra phần tử có tồn tại) ===== */
function updateCartCount() {
  const el = document.getElementById("cart-count");
  if (el) el.textContent = getCart().reduce(function (s, i) { return s + i.qty; }, 0);
}
function updateAccountButton() {
  const btn = document.getElementById("account-btn");
  const user = getCurrentUser();
  // Đã đăng nhập: "Xin chào, <tên>"; chưa: "Tài khoản"
  if (btn) btn.textContent = user ? "Xin chào, " + (user.fullName.trim().split(" ").pop() || user.email) : "Tài khoản";
}
function renderCategoryMenu() {
  const menu = document.getElementById("cat-menu");
  if (!menu) return;
  const cats = getData(KEY.categories);
  menu.innerHTML = cats.length === 0
    ? '<li class="cat-empty">Chưa có danh mục nào.</li>'
    : cats.map(function (c) {
        return '<li><a href="sanpham.html?cat=' + esc(c.id) + '">' + esc(c.name) + "</a></li>";
      }).join("");
}
function setupHeader() {
  const form = document.getElementById("search-form");
  if (form) form.addEventListener("submit", function (e) {
    e.preventDefault();
    window.location.href = "sanpham.html?q=" + encodeURIComponent(document.getElementById("search-input").value.trim());
  });
  const toggle = document.getElementById("cat-toggle");
  if (toggle) toggle.addEventListener("click", function () {
    document.getElementById("cat-menu").classList.toggle("open");
  });
  // Menu danh mục tự đóng khi bấm ra ngoài hoặc nhấn Esc (BUG-12)
  document.addEventListener("click", function (e) {
    const menu = document.getElementById("cat-menu");
    if (menu && !e.target.closest(".cat-wrap")) menu.classList.remove("open");
  });
  document.addEventListener("keydown", function (e) {
    const menu = document.getElementById("cat-menu");
    if (e.key === "Escape" && menu) menu.classList.remove("open");
  });
  // Tab khác đổi giỏ hàng / đăng nhập / đăng xuất thì tab này cập nhật theo (BUG-16)
  window.addEventListener("storage", function (e) {
    if (e.key === null || e.key.indexOf(KEY.cart) === 0 || e.key === KEY.currentUser) {
      updateCartCount();
      updateAccountButton();
    }
  });
}

/* ===== KHỐI 5B: HEADER + FOOTER DÙNG CHUNG (W-10, W-13) =====
   Trước đây header/footer được chép nguyên vào 8 trang HTML. Giờ mỗi trang chỉ cần:
     <body data-page="sanpham">  +  <div id="site-header"></div>  +  <div id="site-footer"></div>
   và chung.js dựng nội dung ở đây. Cách này chạy được cả khi mở file trực tiếp (file://), không cần máy chủ. */
const SITE_NAV = [
  { page: "trangchu", href: "trangchu.html", label: "Trang chủ" },
  { page: "sanpham", href: "sanpham.html", label: "Tất cả sản phẩm" },
  { page: "chonphong", href: "chonphong.html", label: "Chọn quạt theo phòng" },
  { page: "lienhe", href: "lienhe.html", label: "Liên hệ" },
  { page: "gioithieu", href: "gioithieu.html", label: "Giới thiệu" }
];
function headerHtml(page) {
  const links = SITE_NAV.map(function (n) {
    return '<a href="' + n.href + '"' + (n.page === page ? ' class="active"' : "") + ">" + n.label + "</a>";
  }).join("\n      ");
  return '<div class="topbar">\n' +
    '  <div class="container">\n' +
    '    <span>Hotline <b>0903 000 000</b> · 08:00–18:00</span>\n' +
    '    <span>Giao hàng toàn quốc · Bảo hành chính hãng</span>\n' +
    '  </div>\n</div>\n' +
    '<header class="header">\n' +
    '  <div class="container header-row">\n' +
    '    <a href="trangchu.html" class="logo">Quạt<span>Shop</span></a>\n' +
    '    <form id="search-form" class="search">\n' +
    '      <input id="search-input" type="text" placeholder="Bạn muốn tìm quạt gì...">\n' +
    '      <button type="submit">Tìm</button>\n' +
    '    </form>\n' +
    '    <a href="taikhoan.html" id="account-btn" class="btn-outline">Tài khoản</a>\n' +
    '    <a href="giohang.html" class="btn-cart">Giỏ hàng <span id="cart-count" class="badge">0</span></a>\n' +
    '  </div>\n' +
    '  <div class="container nav-row">\n' +
    '    <div class="cat-wrap">\n' +
    '      <button id="cat-toggle" class="cat-btn">☰ Danh mục sản phẩm</button>\n' +
    '      <ul id="cat-menu" class="cat-menu"></ul>\n' +
    '    </div>\n' +
    '    <nav class="nav">\n      ' + links + "\n    </nav>\n" +
    "  </div>\n</header>";
}
function footerHtml() {
  return '<footer class="footer">\n' +
    '  <div class="container footer-grid">\n' +
    '    <div class="footer-brand">\n' +
    '      <a href="trangchu.html" class="logo">Quạt<span>Shop</span></a>\n' +
    '      <p>Cửa hàng quạt dân dụng và công nghiệp chính hãng, giao hàng toàn quốc, bảo hành rõ ràng.</p>\n' +
    '    </div>\n' +
    '    <div><h4>Chính sách</h4><ul>\n' +
    '      <li><a href="gioithieu.html#baohanh">Chính sách bảo hành</a></li>\n' +
    '      <li><a href="gioithieu.html#doitra">Chính sách đổi trả</a></li>\n' +
    '      <li><a href="gioithieu.html#vanchuyen">Chính sách vận chuyển</a></li>\n' +
    '      <li><a href="gioithieu.html#baomat">Chính sách bảo mật</a></li></ul></div>\n' +
    '    <div><h4>Hỗ trợ khách hàng</h4><ul>\n' +
    '      <li><a href="gioithieu.html#muahang">Hướng dẫn mua hàng</a></li>\n' +
    '      <li><a href="gioithieu.html#thanhtoan">Hình thức thanh toán</a></li>\n' +
    '      <li><a href="gioithieu.html#tracuu">Tra cứu đơn hàng</a></li>\n' +
    '      <li><a href="gioithieu.html#faq">Câu hỏi thường gặp</a></li></ul></div>\n' +
    '    <div><h4>Liên hệ</h4><ul>\n' +
    '      <li>Hotline: 0903 000 000</li><li>Email: quatshop@example.com</li><li>Địa chỉ: Hưng Yên</li></ul></div>\n' +
    '  </div>\n' +
    '  <div class="container footer-bottom">\n' +
    '    <p>© 2026 Quạt Shop – Đồ án 2, Trường ĐH Sư phạm Kỹ thuật Hưng Yên. Sinh viên: Đỗ Văn Trọng</p>\n' +
    '  </div>\n</footer>';
}
// Thay 2 ô giữ chỗ bằng header/footer thật (trang quản trị không có ô giữ chỗ nên bỏ qua)
function renderLayout() {
  const head = document.getElementById("site-header");
  if (head) head.outerHTML = headerHtml(document.body.dataset.page || "");
  const foot = document.getElementById("site-footer");
  if (foot) foot.outerHTML = footerHtml();
}

// Thứ tự quan trọng: dữ liệu mẫu -> nâng cấp dữ liệu -> dựng header/footer -> các hành vi của header
document.addEventListener("DOMContentLoaded", function () {
  repairData(); initShared(); initCatalog(); migrateData();
  renderLayout(); renderCategoryMenu(); updateCartCount(); updateAccountButton(); setupHeader();
});

/* ===== KHỐI 6: TIỆN ÍCH DÙNG CHUNG CHO MỌI TRANG ===== */
// Định dạng giá: 450000 -> "450.000đ"
function formatPrice(n) { return (Number(n) || 0).toLocaleString("vi-VN") + "đ"; }
// Hình quạt vẽ bằng SVG (thay cho ảnh)
function fanSvg() {
  return '<svg viewBox="0 0 100 100" fill="none">' +
    '<circle cx="50" cy="50" r="44" stroke="#17694a" stroke-width="3"/>' +
    '<g fill="#17694a"><ellipse cx="50" cy="27" rx="9" ry="19"/>' +
    '<ellipse cx="50" cy="27" rx="9" ry="19" transform="rotate(120 50 50)"/>' +
    '<ellipse cx="50" cy="27" rx="9" ry="19" transform="rotate(240 50 50)"/></g>' +
    '<circle cx="50" cy="50" r="6" fill="#0d3b2a"/></svg>';
}
// Ẩn / hiện phần tử theo id (dùng class "hidden")
function show(id, visible) { document.getElementById(id).classList.toggle("hidden", !visible); }
// Hiện thông báo dưới form: ok = true (màu xanh), false (màu đỏ)
function setMsg(id, text, ok) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = "msg " + (ok ? "ok" : "err");
}
// Chống lỗi hiển thị khi dữ liệu có dấu " < > & (trước đây chép lại ở taikhoan.js, giohang.js, quantri.js)
function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
// Thông báo nhỏ góc phải màn hình (trước đây mỗi trang tự viết 1 bản). Tự tạo ô #toast nếu trang chưa có
let toastTimerId;
function showToast(text) {
  let t = document.getElementById("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    t.className = "toast";
    document.body.appendChild(t);
  }
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(function () { t.classList.remove("show"); }, 1600);
}
// Bỏ dấu tiếng Việt + chữ thường để so khớp không phân biệt dấu / hoa thường (VD: "quat dung" khớp "Quạt đứng")
function foldText(s) {
  return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
}
// Chuẩn hóa số điện thoại (W-12): nhận 0912345678, 091 234 5678, 091.234.5678, +84912345678, 84912345678.
// Trả về dạng chuẩn 0xxxxxxxxx (10 số) hoặc null nếu không hợp lệ
function normalizePhone(s) {
  let t = String(s || "").replace(/[\s.\-()]/g, "");
  if (/^\+84\d{9}$/.test(t)) t = "0" + t.slice(3);
  else if (/^84\d{9}$/.test(t)) t = "0" + t.slice(2);
  return /^0\d{9}$/.test(t) ? t : null;
}
const PHONE_ERROR = "Số điện thoại gồm 10 số, bắt đầu bằng 0 (hoặc +84).";

// Ảnh sản phẩm (W-09): có ảnh admin tải lên thì dùng ảnh đó, chưa có thì dùng hình quạt SVG mặc định.
// Chỉ nhận ảnh dạng data URL hoặc file trong thư mục images/ để tránh nhúng địa chỉ lạ
function hasImage(p) {
  return typeof p.image === "string" &&
    (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(p.image) || /^\.\.\/images\/[\w\-.]+$/.test(p.image));
}
function productImage(p) {
  return hasImage(p) ? '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '">' : fanSvg();
}
// Thẻ sản phẩm dùng chung cho trang chủ, danh sách, chọn theo phòng, sản phẩm liên quan (trước đây chép 4 nơi)
// tagHtml: nhãn nhỏ đặt trên cùng thẻ (VD: "Phù hợp"), có thể bỏ trống
function productCardHtml(p, tagHtml) {
  const old = p.oldPrice ? "<del>" + formatPrice(p.oldPrice) + "</del>" : "";
  const link = "chitiet.html?id=" + esc(p.id);
  return '<div class="product">' + (tagHtml || "") +
    '<a class="thumb" href="' + link + '">' + productImage(p) + "</a>" +
    '<h3><a href="' + link + '">' + esc(p.name) + "</a></h3>" +
    '<p class="meta">Công suất: ' + esc(p.power) + "</p>" + stockBadge(p) +
    '<p class="price">' + formatPrice(p.price) + old + "</p>" +
    addButtonHtml(p) +
    "</div>";
}
// Đổ danh sách thương hiệu vào ô có id cho trước (dùng ở trang chủ và trang giới thiệu)
function renderBrandList(containerId) {
  const box = document.getElementById(containerId);
  if (!box) return;
  const brands = getData(KEY.brands);
  const products = getData(KEY.products);
  box.innerHTML = brands.map(function (b) {
    const has = products.some(function (p) { const x = brandOf(p, brands); return x && x.id === b.id; });
    // Thương hiệu chưa có sản phẩm: làm mờ và không bấm được (tránh dẫn tới trang trống)
    return has
      ? '<a class="brand" style="color:' + esc(b.color) + '" href="sanpham.html?brand=' + esc(b.id) + '">' + esc(b.name) + "</a>"
      : '<span class="brand is-empty" title="Chưa có sản phẩm">' + esc(b.name) + "</span>";
  }).join("");
}
// Lấy thương hiệu của sản phẩm: ưu tiên trường brandId (admin chọn), chưa có thì đoán theo tên
function brandOf(product, brands) {
  if (product.brandId) {
    return brands.find(function (b) { return b.id === product.brandId; }) || null;
  }
  const name = product.name.toLowerCase();
  return brands.find(function (b) { return name.includes(b.name.toLowerCase()); }) || null;
}

/* ===== KHỐI 7: DỮ LIỆU SẢN PHẨM MẪU + NÂNG CẤP DỮ LIỆU ===== */
// featured: true = hiện ở mục "Sản phẩm nổi bật" của trang chủ (admin bật/tắt ở form sản phẩm)
const SEED_PRODUCTS = [
  { id: "p1", categoryId: "cat1", name: "Quạt đứng Senko DH1600", price: 450000, oldPrice: 520000, power: "55W", featured: true },
  { id: "p2", categoryId: "cat1", name: "Quạt đứng Asia L16001", price: 520000, oldPrice: 0, power: "60W", featured: true },
  { id: "p3", categoryId: "cat2", name: "Quạt treo tường Senko T1688", price: 410000, oldPrice: 460000, power: "50W", featured: true },
  { id: "p4", categoryId: "cat3", name: "Quạt hộp Panasonic F-308N", price: 380000, oldPrice: 0, power: "45W", featured: true },
  { id: "p5", categoryId: "cat4", name: "Quạt điều hòa Kangaroo KG50F", price: 2890000, oldPrice: 3290000, power: "80W", featured: true },
  { id: "p6", categoryId: "cat5", name: "Quạt công nghiệp Vinawind 650", price: 1650000, oldPrice: 0, power: "180W", featured: true },
  { id: "p7", categoryId: "cat6", name: "Quạt trần Mitsubishi C56-GY", price: 1490000, oldPrice: 1650000, power: "70W", featured: true },
  { id: "p8", categoryId: "cat3", name: "Quạt hộp Lifan QH-35", price: 320000, oldPrice: 0, power: "40W", featured: true }
];
const SEED_BRANDS = [
  { id: "b1", name: "SENKO", color: "#111111" },
  { id: "b2", name: "Panasonic", color: "#0a4ea3" },
  { id: "b3", name: "ASIA", color: "#2a6f97" },
  { id: "b4", name: "Vinawind", color: "#1d3557" },
  { id: "b5", name: "MITSUBISHI", color: "#c1121f" },
  { id: "b6", name: "Dasin", color: "#1b3a8a" },
  { id: "b7", name: "Deton", color: "#0b3d91" },
  { id: "b8", name: "KDK", color: "#d00000" }
];
// Tồn kho mẫu (cố ý có 1 sản phẩm hết hàng p4 và 1 sản phẩm sắp hết p2 để thấy rõ nghiệp vụ)
const SEED_STOCK = { p1: 25, p2: 3, p3: 15, p4: 0, p5: 8, p6: 12, p7: 10, p8: 30 };

function initCatalog() {
  if (!localStorage.getItem(KEY.products)) setData(KEY.products, SEED_PRODUCTS);
  if (!localStorage.getItem(KEY.brands)) setData(KEY.brands, SEED_BRANDS);
}

/* ===== KHỐI 7B: PHIÊN BẢN DỮ LIỆU + NÂNG CẤP (W-14) =====
   Khóa qs_version lưu phiên bản cấu trúc dữ liệu đang có trong trình duyệt. Mỗi lần đổi cấu trúc:
   tăng DATA_VERSION và thêm 1 hàm vào MIGRATIONS (mỗi hàm chỉ chạy đúng 1 lần, và phải chạy lại nhiều lần vẫn an toàn). */
const DATA_VERSION = 3;
const MIGRATIONS = {
  // v1: sản phẩm chưa có số lượng tồn kho thì gán số mẫu (không có trong bảng thì mặc định 20)
  1: function () {
    const products = getData(KEY.products);
    let changed = false;
    products.forEach(function (p) {
      if (typeof p.stock !== "number") {
        p.stock = SEED_STOCK[p.id] !== undefined ? SEED_STOCK[p.id] : 20;
        changed = true;
      }
    });
    if (changed) setData(KEY.products, products);
  },
  // v2: thêm cờ "nổi bật". Dữ liệu cũ chưa có cờ nào thì giữ đúng hành vi cũ: 8 sản phẩm đầu là nổi bật
  2: function () {
    const products = getData(KEY.products);
    if (products.some(function (p) { return typeof p.featured === "boolean"; })) return;
    products.forEach(function (p, i) { p.featured = i < 8; });
    setData(KEY.products, products);
  },
  // v3: ghi cố định brandId cho sản phẩm (trước đây đoán thương hiệu theo tên), để đổi tên thương hiệu ở admin không làm mất liên kết
  3: function () {
    const brands = getData(KEY.brands);
    const products = getData(KEY.products);
    let changed = false;
    products.forEach(function (p) {
      if (p.brandId) return;
      const b = brandOf(p, brands);
      if (b) { p.brandId = b.id; changed = true; }
    });
    if (changed) setData(KEY.products, products);
  }
};
function migrateData() {
  const stored = parseInt(localStorage.getItem(KEY.version), 10);
  let v = isNaN(stored) ? 0 : stored;
  if (v > DATA_VERSION) return;               // dữ liệu do bản mới hơn tạo ra: không đụng vào
  while (v < DATA_VERSION) {
    v++;
    if (MIGRATIONS[v]) MIGRATIONS[v]();
  }
  localStorage.setItem(KEY.version, String(DATA_VERSION));
}
// Đưa toàn bộ dữ liệu về như mới cài (giữ nguyên phiên đăng nhập). Dùng cho nút "Đặt lại dữ liệu mẫu" ở trang quản trị
function resetSampleData() {
  Object.keys(localStorage).forEach(function (k) {
    if (k.indexOf("qs_") === 0 && k !== KEY.currentUser) localStorage.removeItem(k);
  });
  initShared(); initCatalog(); migrateData();
}

/* ===== KHỐI 8A: GIỎ HÀNG THEO TÀI KHOẢN (W-04) =====
   Khách chưa đăng nhập dùng giỏ "qs_cart". Đã đăng nhập thì dùng giỏ riêng "qs_cart_<id người dùng>",
   nên người này đăng xuất, người khác đăng nhập sẽ không thấy giỏ của nhau. */
function cartKey() {
  const user = getCurrentUser();
  return user ? KEY.cart + "_" + user.id : KEY.cart;
}
function getCart() { return getData(cartKey()); }
function setCart(items) { setData(cartKey(), items); }
// Khi đăng nhập: gộp hàng khách đã bỏ vào giỏ (lúc chưa đăng nhập) vào giỏ của tài khoản
function mergeGuestCart(userId) {
  const guest = getData(KEY.cart);
  if (guest.length === 0) return;
  const userKey = KEY.cart + "_" + userId;
  const cart = getData(userKey);
  guest.forEach(function (g) {
    const item = cart.find(function (i) { return i.productId === g.productId; });
    if (item) item.qty = (Number(item.qty) || 0) + (Number(g.qty) || 0);
    else cart.push({ productId: g.productId, qty: g.qty });
  });
  setData(userKey, cart);
  setData(KEY.cart, []);
}

/* ===== KHỐI 8: TỒN KHO VÀ GIỎ HÀNG ===== */
// Số lượng còn lại của sản phẩm (không có dữ liệu thì coi như hết hàng cho an toàn)
function stockOf(p) { return typeof p.stock === "number" ? p.stock : 0; }

// Cộng / trừ tồn kho theo danh sách {productId, qty}: sign = -1 là trừ kho (đặt hàng), +1 là hoàn kho (hủy đơn)
function applyStock(items, sign) {
  const products = getData(KEY.products);
  items.forEach(function (i) {
    const p = products.find(function (x) { return x.id === i.productId; });
    if (p) p.stock = Math.max(0, stockOf(p) + sign * i.qty);
  });
  setData(KEY.products, products);
}

// Thêm vào giỏ nhưng KHÔNG vượt quá tồn kho (tính cả số đã có trong giỏ).
// Trả về { added: số thực sự thêm, stock: tồn kho, inCart: tổng số trong giỏ sau khi thêm }
function addToCart(productId, qty) {
  qty = Math.max(1, Math.floor(Number(qty)) || 1);
  const product = getData(KEY.products).find(function (p) { return p.id === productId; });
  const stock = product ? stockOf(product) : 0;
  const cart = getCart();
  const item = cart.find(function (i) { return i.productId === productId; });
  const current = item ? item.qty : 0;
  const added = Math.max(0, Math.min(qty, stock - current));
  if (added > 0) {
    if (item) item.qty += added;
    else cart.push({ productId: productId, qty: added });
    setCart(cart);
    updateCartCount();
  }
  return { added: added, stock: stock, inCart: current + added };
}
// Câu thông báo tương ứng với kết quả của addToCart (wanted = số khách muốn thêm)
function cartMessage(r, wanted) {
  if (r.stock === 0) return "Sản phẩm đã hết hàng";
  if (r.added === 0) return "Giỏ hàng đã có đủ số lượng còn lại (" + r.stock + ")";
  if (r.added < wanted) return "Chỉ còn " + r.stock + " sản phẩm, đã thêm " + r.added + " vào giỏ";
  return wanted > 1 ? "Đã thêm " + r.added + " sản phẩm vào giỏ hàng" : "Đã thêm vào giỏ hàng";
}
// Thêm vào giỏ + hiện thông báo (showToast do từng trang tự định nghĩa)
function quickAdd(productId, qty) {
  qty = Math.max(1, Math.floor(Number(qty)) || 1);
  const r = addToCart(productId, qty);
  showToast(cartMessage(r, qty));
  return r;
}
// Nhãn tồn kho trên thẻ sản phẩm: hết hàng / sắp hết (còn 5 trở xuống)
function stockBadge(p) {
  const s = stockOf(p);
  if (s === 0) return '<p class="stock-tag out">Hết hàng</p>';
  if (s <= 5) return '<p class="stock-tag low">Chỉ còn ' + s + " sản phẩm</p>";
  return "";
}
// Nút thêm vào giỏ trên thẻ sản phẩm: hết hàng thì vô hiệu hóa
function addButtonHtml(p) {
  return stockOf(p) === 0
    ? '<button type="button" class="btn-add" disabled>Hết hàng</button>'
    : '<button type="button" class="btn-add" data-id="' + p.id + '">Thêm vào giỏ</button>';
}

// Gộp các dòng trùng sản phẩm trong giỏ và làm sạch số lượng (số nguyên >= 1). Trả về [{productId, qty}]
function mergedCart() {
  const sums = {};
  const ids = [];
  getCart().forEach(function (c) {
    const q = Math.floor(Number(c.qty));
    if (!(q >= 1)) return;                       // bỏ dòng có số lượng sai (0, âm, chữ...)
    if (!(c.productId in sums)) { sums[c.productId] = 0; ids.push(c.productId); }
    sums[c.productId] += q;
  });
  return ids.map(function (id) { return { productId: id, qty: sums[id] }; });
}

// Mã đơn dạng DH + yyMMdd + số thứ tự trong ngày (VD: DH261214003). Luôn kiểm tra với các đơn đã có
// nên không bao giờ trùng, và tra cứu / hủy / đổi trạng thái luôn tác động đúng đơn (W-05)
function newOrderId(orders) {
  const d = new Date();
  const two = function (n) { return String(n).padStart(2, "0"); };
  const prefix = "DH" + String(d.getFullYear()).slice(-2) + two(d.getMonth() + 1) + two(d.getDate());
  const used = {};
  orders.forEach(function (o) { used[String(o.id).toUpperCase()] = true; });
  let n = 1;
  while (used[prefix + String(n).padStart(3, "0")]) n++;
  return prefix + String(n).padStart(3, "0");
}

// ĐẶT HÀNG: chốt chặn cuối cùng về tồn kho. Kiểm tra theo tồn kho HIỆN TẠI, đủ hàng cho mọi sản phẩm
// thì trừ kho và lưu đơn trong cùng một bước; thiếu dù chỉ một sản phẩm thì KHÔNG tạo đơn, KHÔNG trừ kho.
// Trả về { ok: true, order } hoặc { ok: false, problems: [các thông báo] }
function placeOrder(info, user) {
  const products = getData(KEY.products);
  const items = [];
  const problems = [];
  mergedCart().forEach(function (c) {
    const p = products.find(function (x) { return x.id === c.productId; });
    if (!p) { problems.push("Một sản phẩm trong giỏ không còn được bán."); return; }
    const stock = stockOf(p);
    if (stock === 0) problems.push(p.name + " đã hết hàng.");
    else if (c.qty > stock) problems.push(p.name + " chỉ còn " + stock + " sản phẩm (bạn đang chọn " + c.qty + ").");
    else items.push({ productId: p.id, name: p.name, price: p.price, qty: c.qty });
  });
  if (problems.length > 0) return { ok: false, problems: problems };
  if (items.length === 0) return { ok: false, problems: ["Giỏ hàng đang trống."] };

  // Đủ hàng: trừ kho rồi lưu đơn. Phải thành công CẢ HAI hoặc không đổi gì (BUG-01):
  // nếu bộ nhớ trình duyệt đầy giữa chừng thì trả lại nguyên trạng kho + đơn hàng
  const productsBefore = localStorage.getItem(KEY.products);
  const ordersBefore = localStorage.getItem(KEY.orders);
  const orders = getData(KEY.orders);
  const order = {
    id: newOrderId(orders),
    userId: user.id,
    receiver: info.receiver, phone: info.phone, address: info.address, note: info.note, payment: info.payment,
    status: "Chờ xác nhận",
    createdAt: new Date().toISOString(),
    stockDeducted: true,        // đánh dấu đơn này đã trừ kho (để hủy đơn thì hoàn kho đúng)
    items: items,
    total: items.reduce(function (s, i) { return s + i.price * i.qty; }, 0)
  };
  items.forEach(function (i) {
    const p = products.find(function (x) { return x.id === i.productId; });
    p.stock = stockOf(p) - i.qty;
  });
  orders.push(order);
  try {
    setData(KEY.orders, orders);
    setData(KEY.products, products);
  } catch (e) {
    [[KEY.products, productsBefore], [KEY.orders, ordersBefore]].forEach(function (pair) {
      try {
        if (pair[1] === null) localStorage.removeItem(pair[0]); else localStorage.setItem(pair[0], pair[1]);
      } catch (err) { /* khôi phục không được thì thôi, không có gì để làm thêm */ }
    });
    return { ok: false, problems: ["Không đủ bộ nhớ trình duyệt để lưu đơn hàng. Đơn chưa được tạo, kho hàng và giỏ hàng vẫn giữ nguyên. Hãy dọn bớt dữ liệu trình duyệt rồi thử lại."] };
  }
  try { setCart([]); } catch (e) { /* đã lưu đơn xong; giỏ sẽ tự đồng bộ ở lần tải sau */ }   // đặt xong thì làm trống giỏ
  updateCartCount();
  return { ok: true, order: order };
}