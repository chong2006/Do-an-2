/* ===== KHỐI 1: KHỞI CHẠY (chung.js đã nạp getData, setData, KEY, getCurrentUser, show, setMsg, esc...) ===== */
document.addEventListener("DOMContentLoaded", function () {
  showView();   // hiện form đăng nhập hoặc thông tin tài khoản
    setupOrders();  
  document.getElementById("tab-login").addEventListener("click", function () { switchTab("login"); });
  document.getElementById("tab-register").addEventListener("click", function () { switchTab("register"); });
  document.getElementById("login-form").addEventListener("submit", handleLogin);
  document.getElementById("register-form").addEventListener("submit", handleRegister);
  document.getElementById("profile-form").addEventListener("submit", handleSaveProfile);
  document.getElementById("password-form").addEventListener("submit", handleChangePassword);
  document.getElementById("logout-btn").addEventListener("click", handleLogout);
});

/* ===== KHỐI 2: CHUYỂN GIAO DIỆN ===== */
function switchTab(which) {
  show("login-form", which === "login");
  show("register-form", which === "register");
  document.getElementById("tab-login").classList.toggle("active", which === "login");
  document.getElementById("tab-register").classList.toggle("active", which === "register");
}
function showView() {
  const user = getCurrentUser();
  show("auth-box", !user);
  show("profile-box", !!user);
  show("password-box", !!user);
  show("orders-box", !!user);
  if (user) { fillProfile(user); renderMyOrders(user); }
}
function fillProfile(user) {
  document.getElementById("avatar").textContent = user.fullName.trim().charAt(0).toUpperCase();
  document.getElementById("profile-name").textContent = user.fullName;
  document.getElementById("profile-role").textContent = user.role === "admin" ? "Quản trị viên" : "Khách hàng";
  document.getElementById("pf-name").value = user.fullName;
  document.getElementById("pf-email").value = user.email;
  document.getElementById("pf-phone").value = user.phone;
  document.getElementById("pf-address").value = user.address || "";
  show("admin-link", user.role === "admin");   // chỉ admin thấy liên kết quản trị
}

/* ===== KHỐI 3: ĐĂNG NHẬP ===== */
function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim().toLowerCase();
  const pass = document.getElementById("login-pass").value;
  const user = getData(KEY.users).find(function (u) { return u.email === email && u.password === pass; });
  if (!user) return setMsg("login-msg", "Email hoặc mật khẩu không đúng.", false);
  // Lưu phiên: mặc định chỉ trong tab này (sessionStorage); tick "Ghi nhớ đăng nhập" thì giữ lâu dài (W-03)
  loginSession(user.id, document.getElementById("login-remember").checked);
  updateCartCount();                                // giỏ hàng khách đã được gộp vào giỏ của tài khoản
  updateAccountButton();                            // đổi chữ trên header (hàm trong chung.js)
  // Đến từ trang giỏ hàng (?next=giohang.html) thì quay lại đó sau khi đăng nhập (W-13)
  const next = safeNextUrl(new URLSearchParams(window.location.search).get("next"));
  if (next && next.indexOf("taikhoan.html") !== 0) { window.location.href = next; return; }
  showView();
}

/* ===== KHỐI 4: ĐĂNG KÝ ===== */
function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim().toLowerCase();
  const phone = normalizePhone(document.getElementById("reg-phone").value);
  const pass = document.getElementById("reg-pass").value;
  const pass2 = document.getElementById("reg-pass2").value;
  const users = getData(KEY.users);

  if (!name) return setMsg("reg-msg", "Vui lòng nhập họ tên.", false);        // BUG-07: toàn khoảng trắng không hợp lệ
  if (pass.length < 6) return setMsg("reg-msg", "Mật khẩu cần tối thiểu 6 ký tự.", false);
  if (pass !== pass2) return setMsg("reg-msg", "Hai mật khẩu chưa trùng nhau.", false);
  if (!phone) return setMsg("reg-msg", PHONE_ERROR, false);
  if (users.some(function (u) { return u.email === email; })) return setMsg("reg-msg", "Email này đã được đăng ký.", false);

  users.push({ id: "u" + Date.now(), fullName: name, email: email, phone: phone,
               address: "", password: pass, role: "customer" });
  setData(KEY.users, users);
  setMsg("reg-msg", "", true);
  document.getElementById("register-form").reset();
  document.getElementById("login-email").value = email;   // điền sẵn email cho bước đăng nhập
  switchTab("login");
  setMsg("login-msg", "Đăng ký thành công, hãy đăng nhập.", true);
}

/* ===== KHỐI 5: CẬP NHẬT THÔNG TIN & ĐĂNG XUẤT ===== */
function handleSaveProfile(e) {
  e.preventDefault();
  const phone = normalizePhone(document.getElementById("pf-phone").value);
  if (!phone) return setMsg("pf-msg", PHONE_ERROR, false);
  const current = getCurrentUser();
  if (!current) {                                       // BUG-09: phiên đã mất (vd đăng xuất ở tab khác)
    showView();
    return setMsg("login-msg", "Phiên đăng nhập đã hết, hãy đăng nhập lại.", false);
  }
  const fullName = document.getElementById("pf-name").value.trim();
  if (!fullName) return setMsg("pf-msg", "Vui lòng nhập họ tên.", false);       // BUG-07
  const users = getData(KEY.users).map(function (u) {
    if (u.id !== current.id) return u;
    u.fullName = fullName;
    u.phone = phone;
    u.address = document.getElementById("pf-address").value.trim();
    return u;
  });
  setData(KEY.users, users);
  updateAccountButton();
  fillProfile(getCurrentUser());
  setMsg("pf-msg", "Đã lưu thay đổi.", true);
}
// Đổi mật khẩu (W-12): phải nhập đúng mật khẩu hiện tại; mật khẩu mới tối thiểu 6 ký tự, không toàn khoảng trắng
function handleChangePassword(e) {
  e.preventDefault();
  const current = getCurrentUser();
  if (!current) return setMsg("pw-msg", "Phiên đăng nhập đã hết, hãy đăng nhập lại.", false);
  const oldPass = document.getElementById("pw-old").value;
  const newPass = document.getElementById("pw-new").value;
  const newPass2 = document.getElementById("pw-new2").value;
  if (oldPass !== current.password) return setMsg("pw-msg", "Mật khẩu hiện tại không đúng.", false);
  if (newPass.length < 6 || newPass.trim() === "") return setMsg("pw-msg", "Mật khẩu mới cần tối thiểu 6 ký tự (không chỉ toàn khoảng trắng).", false);
  if (newPass !== newPass2) return setMsg("pw-msg", "Hai mật khẩu mới chưa trùng nhau.", false);
  if (newPass === oldPass) return setMsg("pw-msg", "Mật khẩu mới phải khác mật khẩu hiện tại.", false);
  const users = getData(KEY.users);
  users.find(function (u) { return u.id === current.id; }).password = newPass;
  setData(KEY.users, users);
  document.getElementById("password-form").reset();
  setMsg("pw-msg", "Đã đổi mật khẩu.", true);
}
function handleLogout() {
  clearSession();
  updateCartCount();                  // về giỏ hàng của khách vãng lai
  updateAccountButton();
  showView();
  switchTab("login");
}

/* ===== KHỐI 6: ĐƠN HÀNG CỦA TÔI (khách xem lại các đơn đã đặt, hủy đơn chưa được xác nhận) ===== */
function setupOrders() {
  document.getElementById("my-orders").addEventListener("click", handleCancelOrder);
  if (window.location.hash === "#orders" && getCurrentUser()) {
    document.getElementById("orders-box").scrollIntoView();   // đến từ nút "Xem đơn hàng của tôi" ở trang giỏ hàng
  }
}
const STATUS_CLASS = { "Chờ xác nhận": "wait", "Đang giao": "ship", "Hoàn thành": "done", "Đã hủy": "cancel" };

function renderMyOrders(user) {
  // Chỉ lấy đơn của chính người đang đăng nhập, đơn mới nhất lên đầu
  const orders = getData(KEY.orders).filter(function (o) { return o.userId === user.id; }).reverse();
  const box = document.getElementById("my-orders");
  if (orders.length === 0) {
    box.innerHTML = '<p class="empty-orders">Bạn chưa có đơn hàng nào. <a href="sanpham.html">Mua sắm ngay</a></p>';
    return;
  }
  const openFirst = window.location.hash === "#orders";   // vừa đặt hàng xong thì mở sẵn đơn mới nhất
  box.innerHTML = orders.map(function (o, index) {
    const items = o.items.map(function (i) {
      return "<li><span>" + esc(i.name) + " × " + i.qty + "</span><span>" + formatPrice(i.price * i.qty) + "</span></li>";
    }).join("");
    // Chỉ hủy được khi cửa hàng chưa xác nhận đơn
    const cancel = o.status === "Chờ xác nhận"
      ? '<button type="button" class="btn-cancel" data-cancel="' + o.id + '">Hủy đơn</button>' : "";
    return '<details class="order"' + (openFirst && index === 0 ? " open" : "") + ">" +
      "<summary><b>" + esc(o.id) + '</b><span class="o-date">' + new Date(o.createdAt).toLocaleDateString("vi-VN") +
      '</span><span class="o-status s-' + (STATUS_CLASS[o.status] || "wait") + '">' + esc(o.status) +
      '</span><span class="o-total">' + formatPrice(o.total) + "</span></summary>" +
      '<div class="order-body"><ul class="o-items">' + items + "</ul>" +
      "<p><b>Người nhận:</b> " + esc(o.receiver) + " – " + esc(o.phone) + "</p>" +
      "<p><b>Địa chỉ:</b> " + esc(o.address) + "</p>" +
      "<p><b>Thanh toán:</b> " + esc(o.payment) + "</p>" +
      (o.note ? "<p><b>Ghi chú:</b> " + esc(o.note) + "</p>" : "") + cancel + "</div></details>";
  }).join("");
}
function handleCancelOrder(e) {
  const btn = e.target.closest("button[data-cancel]");
  if (!btn) return;
  const user = getCurrentUser();
  if (!user) return;
  if (!confirm("Bạn chắc chắn muốn hủy đơn " + btn.dataset.cancel + "?")) return;

  const orders = getData(KEY.orders);
  const o = orders.find(function (x) { return x.id === btn.dataset.cancel && x.userId === user.id; });
  if (!o || o.status !== "Chờ xác nhận") return;   // chỉ hủy được đơn của mình và chưa được xác nhận
  if (o.stockDeducted) applyStock(o.items, +1);    // hoàn lại tồn kho (hàm trong chung.js)
  o.status = "Đã hủy";
  setData(KEY.orders, orders);
  renderMyOrders(user);
}