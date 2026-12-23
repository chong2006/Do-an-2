/* ===== TRANG CHỦ =====
   chung.js (nạp trước file này) đã có: KEY, getData, setData, dữ liệu mẫu, formatPrice, fanSvg,
   giỏ hàng (addToCart, quickAdd, updateCartCount), tồn kho, và hành vi header (tìm kiếm, menu danh mục).
   Cũng có sẵn trong chung.js: esc, showToast, productCardHtml, renderBrandList, header/footer.
   File này chỉ chứa phần riêng của trang chủ – KHÔNG khai báo lại những thứ trên. */

/* ===== KHỐI 1: KHỞI CHẠY KHI TRANG TẢI XONG ===== */
document.addEventListener("DOMContentLoaded", function () {
  renderCategories();    // đổ ô danh mục ở giữa trang
  renderProducts();      // đổ sản phẩm nổi bật
  renderBrandList("brand-list");   // đổ thương hiệu (hàm trong chung.js)
  renderHeroFan();       // ảnh nền banner (images/hero-quat.png), chưa có ảnh thì dùng hình quạt SVG
  document.getElementById("product-list").addEventListener("click", handleAdd);
});

/* ===== ẢNH MINH HỌA (không bắt buộc): thiếu file ảnh thì tự quay về hình quạt SVG ===== */
// Tên file ảnh danh mục trong images/danh-muc/ (danh mục admin thêm mới dùng mã danh mục: <mã>.jpg)
const CAT_IMAGE = { cat1: "quat-dung", cat2: "quat-treo-tuong", cat3: "quat-hop", cat4: "quat-dieu-hoa", cat5: "quat-cong-nghiep", cat6: "quat-tran" };
// Thay các ảnh trong container bằng hình quạt SVG nếu file ảnh không tải được
function fallbackToFan(container) {
  container.querySelectorAll("img[data-fallback]").forEach(function (img) {
    img.addEventListener("error", function () { img.outerHTML = fanSvg(); });
  });
}
// Banner: có ảnh thì làm nền cho cả ô lớn, không có thì hiện hình quạt SVG
function renderHeroFan() {
  const box = document.getElementById("hero-fan");
  const img = new Image();
  img.onload = function () { box.closest(".hero-main").classList.add("has-photo"); };
  img.onerror = function () { box.innerHTML = fanSvg(); };
  img.src = "../images/hero-quat.png";
}

/* ===== KHỐI 2: HIỂN THỊ DANH MỤC (menu xổ xuống do chung.js lo) ===== */
function renderCategories() {
  const cats = getData(KEY.categories);
  document.getElementById("category-list").innerHTML = cats.length === 0
    ? '<p class="empty">Chưa có danh mục nào.</p>'
    : cats.map(function (c) {
        const file = (CAT_IMAGE[c.id] || c.id) + ".jpg";
        return '<a class="cat-item" href="sanpham.html?cat=' + esc(c.id) + '">' +
          '<img src="../images/danh-muc/' + esc(file) + '" alt="" data-fallback="1">' + esc(c.name) + "</a>";
      }).join("");
  fallbackToFan(document.getElementById("category-list"));
}

/* ===== KHỐI 3: HIỂN THỊ SẢN PHẨM NỔI BẬT (sản phẩm admin đã bật cờ "nổi bật", tối đa 8) ===== */
function renderProducts() {
  const all = getData(KEY.products);
  const products = all.filter(function (p) { return p.featured === true; }).slice(0, 8);
  document.getElementById("product-list").innerHTML = products.length === 0
    ? '<p class="empty">' + (all.length === 0 ? "Chưa có sản phẩm nào." : "Chưa có sản phẩm nổi bật.") + "</p>"
    : products.map(function (p) { return productCardHtml(p); }).join("");   // thẻ sản phẩm dùng chung (chung.js)
}

/* ===== KHỐI 4: THÊM VÀO GIỎ (có kiểm tra tồn kho, hàm quickAdd trong chung.js) ===== */
function handleAdd(e) {
  const btn = e.target.closest(".btn-add");
  if (!btn || btn.disabled) return;
  quickAdd(btn.dataset.id);
}
