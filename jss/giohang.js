/* ===== TRANG GIỎ HÀNG =====
   chung.js (nạp trước file này) đã có: KEY, getData, setData, getCurrentUser, updateCartCount,
   formatPrice, fanSvg, show, setMsg, esc, showToast, getCart/setCart (giỏ theo tài khoản), normalizePhone, stockOf, mergedCart, placeOrder.
   File này chỉ chứa phần riêng của trang giỏ hàng – KHÔNG khai báo lại những thứ trên. */

/* ===== KHỐI 1: KHỞI CHẠY ===== */
document.addEventListener("DOMContentLoaded", function () {
  const notices = syncCartWithStock();   // làm sạch giỏ theo tồn kho hiện tại
  renderCart();
  showNotices(notices);
  fillCheckoutForm();

  document.getElementById("cart-items").addEventListener("click", handleItemClick);
  document.getElementById("clear-cart").addEventListener("click", handleClearCart);
  document.getElementById("checkout-form").addEventListener("submit", handleCheckout);
  // Tab khác thêm / xóa hàng thì giỏ ở tab này vẽ lại theo (BUG-16). Badge trên header do chung.js lo
  window.addEventListener("storage", function (e) {
    if (e.key === null || e.key.indexOf(KEY.cart) === 0 || e.key === KEY.products) {
      showNotices(syncCartWithStock());
      renderCart();
    }
  });
});

/* ===== KHỐI 2: TIỆN ÍCH RIÊNG CỦA TRANG ===== */
function findProduct(id) {
  return getData(KEY.products).find(function (p) { return p.id === id; }) || null;
}
// Hiện (hoặc ẩn nếu danh sách rỗng) khung thông báo màu cam phía trên giỏ hàng
function showNotices(list) {
  document.getElementById("cart-notice").innerHTML = list.map(esc).join("<br>");
  show("cart-notice", list.length > 0);
}

/* ===== KHỐI 3: ĐỒNG BỘ GIỎ HÀNG VỚI TỒN KHO ===== */
// Gộp dòng trùng, bỏ sản phẩm không còn bán / hết hàng, hạ số lượng về mức tồn kho còn lại.
// Ghi lại giỏ đã làm sạch và trả về danh sách thông báo cho khách biết đã đổi gì.
function syncCartWithStock() {
  const notices = [];
  const cart = [];
  mergedCart().forEach(function (c) {
    const p = findProduct(c.productId);
    if (!p) { notices.push("Một sản phẩm không còn được bán nên đã được xóa khỏi giỏ hàng."); return; }
    const stock = stockOf(p);
    if (stock === 0) { notices.push(p.name + " đã hết hàng nên đã được xóa khỏi giỏ hàng."); return; }
    if (c.qty > stock) {
      notices.push(p.name + " chỉ còn " + stock + " sản phẩm, số lượng trong giỏ đã được điều chỉnh.");
      cart.push({ productId: c.productId, qty: stock });
      return;
    }
    cart.push(c);
  });
  setCart(cart);
  updateCartCount();
  return notices;
}

/* ===== KHỐI 4: HIỂN THỊ GIỎ HÀNG ===== */
// Ghép từng dòng giỏ với thông tin sản phẩm (bỏ dòng mà sản phẩm đã bị xóa)
function cartLines() {
  const products = getData(KEY.products);
  const lines = [];
  getCart().forEach(function (c) {
    const p = products.find(function (x) { return x.id === c.productId; });
    if (p) lines.push({ product: p, qty: c.qty });
  });
  return lines;
}
function renderCart() {
  const lines = cartLines();
  show("cart-empty", lines.length === 0);
  show("cart-content", lines.length > 0);
  if (lines.length === 0) return;

  let total = 0;
  document.getElementById("cart-items").innerHTML = lines.map(function (l) {
    const p = l.product;
    const stock = stockOf(p);
    const lineTotal = p.price * l.qty;
    total += lineTotal;
    return '<div class="item">' +
      '<div class="thumb">' + productImage(p) + "</div>" +
      "<div><h3>" + esc(p.name) + "</h3>" +
        '<p class="meta">Công suất: ' + esc(p.power) + " · " + (stock <= 5 ? "Chỉ còn " + stock + " sản phẩm" : "Còn hàng") + "</p>" +
        '<p class="price">' + formatPrice(p.price) + "</p></div>" +
      '<div class="qty">' +
        '<button type="button" data-act="dec" data-id="' + p.id + '" aria-label="Giảm số lượng"' + (l.qty <= 1 ? " disabled" : "") + ">−</button>" +
        "<span>" + l.qty + "</span>" +
        '<button type="button" data-act="inc" data-id="' + p.id + '" aria-label="Tăng số lượng"' + (l.qty >= stock ? " disabled" : "") + ">+</button>" +
      "</div>" +
      '<div class="line-total">' + formatPrice(lineTotal) + "</div>" +
      '<button type="button" class="remove" data-act="remove" data-id="' + p.id + '" aria-label="Xóa khỏi giỏ hàng">✕</button>' +
      "</div>";
  }).join("");

  document.getElementById("sum-sub").textContent = formatPrice(total);
  document.getElementById("sum-total").textContent = formatPrice(total);   // phí vận chuyển miễn phí
}

/* ===== KHỐI 5: TĂNG / GIẢM / XÓA TỪNG SẢN PHẨM, XÓA TOÀN BỘ ===== */
function handleItemClick(e) {
  const btn = e.target.closest("button[data-act]");
  if (!btn || btn.disabled) return;
  let cart = getCart();
  const item = cart.find(function (i) { return i.productId === btn.dataset.id; });
  if (!item) return;

  const notices = [];
  if (btn.dataset.act === "remove") {
    cart = cart.filter(function (i) { return i.productId !== btn.dataset.id; });
  } else if (btn.dataset.act === "dec") {
    item.qty = Math.max(1, item.qty - 1);
  } else if (btn.dataset.act === "inc") {
    const p = findProduct(item.productId);
    const stock = p ? stockOf(p) : 0;
    if (item.qty < stock) item.qty += 1;
    else notices.push("Chỉ còn " + stock + " sản phẩm, không thể thêm nữa.");
  }
  setCart(cart);
  updateCartCount();
  renderCart();
  showNotices(notices);
}
function handleClearCart() {
  if (!confirm("Bạn chắc chắn muốn xóa toàn bộ giỏ hàng?")) return;
  setCart([]);
  updateCartCount();
  renderCart();
  showNotices([]);
}

/* ===== KHỐI 6: FORM ĐẶT HÀNG ===== */
// Đã đăng nhập thì điền sẵn thông tin người nhận từ tài khoản
function fillCheckoutForm() {
  const user = getCurrentUser();
  if (!user) return;
  document.getElementById("co-name").value = user.fullName || "";
  document.getElementById("co-phone").value = user.phone || "";
  document.getElementById("co-address").value = user.address || "";
}
// Chưa đăng nhập: báo lỗi kèm nút dẫn tới trang đăng nhập; đăng nhập xong sẽ tự quay lại giỏ hàng (?next=)
function askLogin() {
  setMsg("co-msg", "Bạn cần đăng nhập để đặt hàng. ", false);
  const a = document.createElement("a");
  a.href = "taikhoan.html?next=giohang.html";
  a.className = "msg-link";
  a.textContent = "Đăng nhập ngay";
  document.getElementById("co-msg").appendChild(a);
}
function handleCheckout(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return askLogin();

  const receiver = document.getElementById("co-name").value.trim();
  const phone = document.getElementById("co-phone").value.trim();
  const address = document.getElementById("co-address").value.trim();
  const note = document.getElementById("co-note").value.trim();
  const payment = document.querySelector('input[name="payment"]:checked').value;

  if (!receiver || !address) return setMsg("co-msg", "Vui lòng nhập đủ họ tên và địa chỉ giao hàng.", false);
  const phoneOk = normalizePhone(phone);
  if (!phoneOk) return setMsg("co-msg", PHONE_ERROR, false);

  // placeOrder (chung.js) kiểm tra tồn kho lần cuối, đủ hàng mới trừ kho và tạo đơn
  const result = placeOrder({ receiver: receiver, phone: phoneOk, address: address, note: note, payment: payment }, user);
  if (!result.ok) {
    const notices = syncCartWithStock();   // tồn kho đã đổi: cập nhật lại giỏ cho khớp
    renderCart();
    showNotices(notices.length > 0 ? notices : result.problems);
    return setMsg("co-msg", "Chưa thể đặt hàng, vui lòng kiểm tra lại giỏ hàng.", false);
  }

  setMsg("co-msg", "", true);
  showNotices([]);
  show("cart-empty", false);
  show("cart-content", false);
  document.getElementById("order-id").textContent = result.order.id;
  show("order-done", true);
  window.scrollTo(0, 0);
}