/* ===== KHỐI 1: TRẠNG THÁI BỘ LỌC (đọc từ địa chỉ trang: ?cat=...&brand=...&q=...&price=...&sort=...&page=...&per=...) =====
   Mọi bộ lọc, cách sắp xếp, trang đang xem đều được ghi ngược lại lên địa chỉ trang (xem syncUrl),
   nên bấm F5 hoặc gửi link cho người khác vẫn giữ nguyên kết quả đang xem (W-07). */
const urlParams = new URLSearchParams(window.location.search);
// Các mức giá để lọc: lấy sản phẩm có min <= giá < max
const PRICE_RANGES = [
  { id: "", label: "Tất cả mức giá", min: 0, max: Infinity },
  { id: "lt500", label: "Dưới 500.000đ", min: 0, max: 500000 },
  { id: "mid", label: "500.000đ – 1.500.000đ", min: 500000, max: 1500000 },
  { id: "gt1500", label: "Trên 1.500.000đ", min: 1500000, max: Infinity }
];
const SORTS = ["", "price-asc", "price-desc", "name"];
const PAGE_SIZES = [12, 24, 48];       // các lựa chọn "số sản phẩm mỗi trang" (W-06)

// Chỉ nhận giá trị hợp lệ từ địa chỉ trang (giá trị lạ thì bỏ qua, tránh lỗi)
function validPrice(v) { return PRICE_RANGES.some(function (r) { return r.id === v; }) ? v : ""; }
function validSort(v) { return SORTS.indexOf(v) !== -1 ? v : ""; }
function validPer(v) { const n = parseInt(v, 10); return PAGE_SIZES.indexOf(n) !== -1 ? n : PAGE_SIZES[0]; }
function validPage(v) { const n = parseInt(v, 10); return n >= 1 ? n : 1; }

const state = {
  cat: urlParams.get("cat") || "",
  brand: urlParams.get("brand") || "",
  q: (urlParams.get("q") || "").trim(),
  price: validPrice(urlParams.get("price")),
  sort: validSort(urlParams.get("sort")),
  per: validPer(urlParams.get("per")),
  page: validPage(urlParams.get("page"))
};

/* ===== KHỐI 2: KHỞI CHẠY (chung.js đã nạp dữ liệu mẫu, getData, addToCart, formatPrice, productCardHtml...) ===== */
document.addEventListener("DOMContentLoaded", function () {
  document.getElementById("search-input").value = state.q;   // giữ từ khóa trên ô tìm kiếm
  document.getElementById("sort").value = state.sort;
  document.getElementById("per-page").value = String(state.per);
  renderFilters();
  renderProducts();
  document.querySelector(".filters").addEventListener("click", handleFilterClick);
  document.getElementById("reset-filter").addEventListener("click", resetFilters);
  document.getElementById("sort").addEventListener("change", function (e) {
    state.sort = validSort(e.target.value);
    state.page = 1;
    renderProducts();
  });
  document.getElementById("per-page").addEventListener("change", function (e) {
    state.per = validPer(e.target.value);
    state.page = 1;
    renderProducts();
  });
  document.getElementById("pager").addEventListener("click", handlePagerClick);
  document.getElementById("product-list").addEventListener("click", handleAddClick);
});

// Ghi bộ lọc hiện tại lên địa chỉ trang (không tải lại trang, không thêm mục vào lịch sử)
function syncUrl() {
  const p = new URLSearchParams();
  if (state.cat) p.set("cat", state.cat);
  if (state.brand) p.set("brand", state.brand);
  if (state.q) p.set("q", state.q);
  if (state.price) p.set("price", state.price);
  if (state.sort) p.set("sort", state.sort);
  if (state.per !== PAGE_SIZES[0]) p.set("per", state.per);
  if (state.page > 1) p.set("page", state.page);
  const qs = p.toString();
  try { history.replaceState(null, "", qs ? "?" + qs : window.location.pathname); } catch (e) { /* mở bằng file:// có thể bị chặn: bỏ qua */ }
}

/* ===== KHỐI 3: LỌC VÀ SẮP XẾP ===== */

function getFilteredProducts() {
  const brands = getData(KEY.brands);
  const range = PRICE_RANGES.find(function (r) { return r.id === state.price; });
  const list = getData(KEY.products).filter(function (p) {
    if (state.cat && p.categoryId !== state.cat) return false;
    if (state.brand) {
      const b = brandOf(p, brands);
      if (!b || b.id !== state.brand) return false;
    }
    if (p.price < range.min || p.price >= range.max) return false;
    if (state.q && !foldText(p.name).includes(foldText(state.q))) return false;   // BUG-10: tìm không phân biệt dấu
    return true;
  });
  if (state.sort === "price-asc") list.sort(function (a, b) { return a.price - b.price; });
  if (state.sort === "price-desc") list.sort(function (a, b) { return b.price - a.price; });
  if (state.sort === "name") list.sort(function (a, b) { return a.name.localeCompare(b.name, "vi"); });
  return list;
}

/* ===== KHỐI 4: HIỂN THỊ BỘ LỌC ===== */
// Tạo 1 nhóm nút lọc; nút đang chọn có class "active"
function optionHtml(group, value, label) {
  const active = state[group] === value ? " active" : "";
  return '<li><button type="button" class="opt' + active + '" data-group="' + group +
         '" data-value="' + esc(value) + '">' + esc(label) + "</button></li>";
}
function renderFilters() {
  const cats = getData(KEY.categories);
  const brands = getData(KEY.brands);
  document.getElementById("filter-cat").innerHTML =
    optionHtml("cat", "", "Tất cả") + cats.map(function (c) { return optionHtml("cat", c.id, c.name); }).join("");
  document.getElementById("filter-brand").innerHTML =
    optionHtml("brand", "", "Tất cả") + brands.map(function (b) { return optionHtml("brand", b.id, b.name); }).join("");
  document.getElementById("filter-price").innerHTML =
    PRICE_RANGES.map(function (r) { return optionHtml("price", r.id, r.label); }).join("");
}
function handleFilterClick(e) {
  const btn = e.target.closest("button[data-group]");
  if (!btn) return;
  state[btn.dataset.group] = btn.dataset.value;
  state.page = 1;                      // đổi bộ lọc thì quay về trang 1
  renderFilters();
  renderProducts();
}
function resetFilters() {
  state.cat = ""; state.brand = ""; state.q = ""; state.price = ""; state.sort = ""; state.page = 1;
  state.per = PAGE_SIZES[0];
  document.getElementById("sort").value = "";
  document.getElementById("per-page").value = String(state.per);
  document.getElementById("search-input").value = "";
  renderFilters();
  renderProducts();                    // renderProducts tự xóa ?cat=... khỏi thanh địa chỉ (syncUrl)
}

/* ===== KHỐI 5: HIỂN THỊ DANH SÁCH SẢN PHẨM (có phân trang) ===== */
function renderProducts() {
  const list = getFilteredProducts();

  // Phân trang: tính số trang, kéo trang hiện tại về mức hợp lệ (VD: đang ở trang 5 rồi lọc còn 1 trang)
  const pages = Math.max(1, Math.ceil(list.length / state.per));
  if (state.page > pages) state.page = pages;
  const start = (state.page - 1) * state.per;
  const pageItems = list.slice(start, start + state.per);

  // Tiêu đề trang theo bộ lọc đang dùng
  let title = "Tất cả sản phẩm";
  if (state.q) title = 'Kết quả cho "' + state.q + '"';
  else if (state.cat) {
    const c = getData(KEY.categories).find(function (x) { return x.id === state.cat; });
    title = c ? c.name : "Danh mục không tồn tại";          // BUG-13: mã danh mục sai thì báo rõ, không ghi "Tất cả"
  } else if (state.brand) {
    const b = getData(KEY.brands).find(function (x) { return x.id === state.brand; });
    if (!b) title = "Thương hiệu không tồn tại";
  }
  document.getElementById("page-title").textContent = title;
  document.getElementById("result-count").textContent = "Có " + list.length + " sản phẩm" +
    (pages > 1 ? " (đang xem " + (start + 1) + "–" + (start + pageItems.length) + ")" : "");

  document.getElementById("no-result").classList.toggle("hidden", list.length > 0);
  document.getElementById("product-list").innerHTML =
    pageItems.map(function (p) { return productCardHtml(p); }).join("");   // thẻ sản phẩm dùng chung (chung.js)
  renderPager(pages);
  syncUrl();
}

// Thanh phân trang: « Trước | 1 2 3 … 9 | Sau »  (chỉ hiện khi có từ 2 trang trở lên)
function pageNumbers(current, pages) {
  if (pages <= 7) return Array.from({ length: pages }, function (_, i) { return i + 1; });
  const set = { 1: true, 2: true, [pages - 1]: true, [pages]: true, [current - 1]: true, [current]: true, [current + 1]: true };
  const out = [];
  let last = 0;
  for (let n = 1; n <= pages; n++) {
    if (!set[n]) continue;
    if (n - last > 1) out.push("…");
    out.push(n);
    last = n;
  }
  return out;
}
function renderPager(pages) {
  const box = document.getElementById("pager");
  box.classList.toggle("hidden", pages <= 1);
  if (pages <= 1) { box.innerHTML = ""; return; }
  const cur = state.page;
  let html = '<button type="button" class="pg" data-page="' + (cur - 1) + '"' + (cur <= 1 ? " disabled" : "") + '>« Trước</button>';
  pageNumbers(cur, pages).forEach(function (n) {
    html += n === "…" ? '<span class="pg-gap">…</span>'
      : '<button type="button" class="pg' + (n === cur ? " active" : "") + '" data-page="' + n + '"' +
        (n === cur ? ' aria-current="page"' : "") + ">" + n + "</button>";
  });
  html += '<button type="button" class="pg" data-page="' + (cur + 1) + '"' + (cur >= pages ? " disabled" : "") + ">Sau »</button>";
  box.innerHTML = html;
}
function handlePagerClick(e) {
  const btn = e.target.closest("button[data-page]");
  if (!btn || btn.disabled) return;
  state.page = parseInt(btn.dataset.page, 10);
  renderProducts();
  document.querySelector(".shop-head").scrollIntoView();   // cuộn lên đầu danh sách
}

/* ===== KHỐI 6: THÊM VÀO GIỎ (thông báo showToast nằm trong chung.js) ===== */
function handleAddClick(e) {
  const btn = e.target.closest(".btn-add");
  if (!btn || !btn.dataset.id) return;
  quickAdd(btn.dataset.id);          // hàm trong chung.js (có kiểm tra tồn kho)
}
