/* ===== KHỐI 1: BIẾN CHUNG + HÀM TIỆN ÍCH ===== */
const STATUSES = ["Chờ xác nhận", "Đang giao", "Hoàn thành", "Đã hủy"];
// Luồng trạng thái đơn hàng (BUG-14): chỉ đi tiến, hủy được khi chưa hoàn thành; "Hoàn thành" và "Đã hủy" là trạng thái cuối, không đổi nữa
const NEXT_STATUS = {
  "Chờ xác nhận": ["Đang giao", "Đã hủy"],
  "Đang giao": ["Hoàn thành", "Đã hủy"],
  "Hoàn thành": [],
  "Đã hủy": []
};
let editingId = null;   // id sản phẩm đang sửa (null = đang thêm mới)

// (esc, showToast, show, setMsg dùng chung nằm trong chung.js)
// (foldText - bỏ dấu tiếng Việt để tìm kiếm - nằm trong chung.js)
// Từ khóa trong ô tìm kiếm của từng bảng (ô có id q-<tên mục>)
function searchTerm(name) {
  const el = document.getElementById("q-" + name);
  return el ? foldText(el.value.trim()) : "";
}
function matchesTerm(term, values) {
  return !term || foldText(values.join(" ")).indexOf(term) !== -1;
}
function catName(id) {
  const c = getData(KEY.categories).find(function (x) { return x.id === id; });
  return c ? c.name : "—";
}
// Tạo bảng từ tiêu đề + các dòng HTML; không có dòng nào thì báo trống
function tableHtml(headers, rows, searching) {
  if (rows.length === 0) return '<tbody><tr><td class="none">' + (searching ? "Không có kết quả phù hợp." : "Chưa có dữ liệu.") + "</td></tr></tbody>";
  return "<thead><tr>" + headers.map(function (h) { return "<th>" + h + "</th>"; }).join("") +
         "</tr></thead><tbody>" + rows.join("") + "</tbody>";
}
function openModal(title, html) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = html;
  show("modal", true);
}
function closeModal() { show("modal", false); }

/* ===== KHỐI 2: KHỞI CHẠY + PHÂN QUYỀN (chỉ role "admin" mới vào được) ===== */
document.addEventListener("DOMContentLoaded", function () {
  const me = getCurrentUser();
  if (!me || me.role !== "admin") { show("denied", true); return; }
  show("admin-app", true);
  document.getElementById("admin-name").textContent = me.fullName;

  document.querySelector(".side").addEventListener("click", function (e) {
    const btn = e.target.closest("button[data-section]");
    if (btn) showSection(btn.dataset.section);
  });
  document.getElementById("admin-app").addEventListener("click", handleAction);
  document.getElementById("admin-app").addEventListener("change", handleStatusChange);
  // Gõ vào ô tìm kiếm của bảng nào thì vẽ lại đúng bảng đó
  document.getElementById("admin-app").addEventListener("input", function (e) {
    const box = e.target.closest("input[data-search]");
    if (box) SECTIONS[box.dataset.search]();
  });
  document.getElementById("btn-export").addEventListener("click", exportData);
  document.getElementById("btn-reset").addEventListener("click", resetAllData);
  document.getElementById("backup-file").addEventListener("change", function (e) {
    if (e.target.files[0]) importData(e.target.files[0]);
    e.target.value = "";                      // cho phép chọn lại cùng 1 file
  });
  document.getElementById("category-form").addEventListener("submit", addCategory);
  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal").addEventListener("click", function (e) {
    if (e.target.id === "modal") closeModal();   // bấm ra ngoài hộp thoại để đóng
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeModal();       // nhấn Esc để đóng hộp thoại (BUG-12)
  });
  document.getElementById("logout-btn").addEventListener("click", function () {
    clearSession();
    window.location.href = "taikhoan.html";
  });
  showSection("dashboard");
});

// Chuyển giữa các mục menu bên trái, mỗi lần chuyển vẽ lại dữ liệu mới nhất
const SECTIONS = { dashboard: renderDashboard, products: renderProducts, categories: renderCategories,
                   brands: renderBrands, orders: renderOrders, users: renderUsers, contacts: renderContacts,
                   backup: renderBackup };
function showSection(name) {
  Object.keys(SECTIONS).forEach(function (k) {
    show("sec-" + k, k === name);
    document.querySelector('.side-btn[data-section="' + k + '"]').classList.toggle("active", k === name);
  });
  SECTIONS[name]();
}
// Một nơi xử lý tất cả nút có data-act (Sửa, Xóa, Chi tiết...)
function handleAction(e) {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const id = btn.dataset.id;
  switch (btn.dataset.act) {
    case "p-add": openProductForm(null); break;
    case "p-edit": openProductForm(id); break;
    case "p-del": deleteProduct(id); break;
    case "c-edit": renameCategory(id); break;
    case "c-del": deleteCategory(id); break;
    case "b-add": openBrandForm(null); break;
    case "b-edit": openBrandForm(id); break;
    case "b-del": deleteBrand(id); break;
    case "o-view": viewOrder(id); break;
    case "u-del": deleteUser(id); break;
        case "m-view": viewContact(id); break;
    case "m-del": deleteContact(id); break;
  }
}

/* ===== KHỐI 3: TỔNG QUAN ===== */
function renderDashboard() {
  const orders = getData(KEY.orders);
  const products = getData(KEY.products);
  const revenue = orders.filter(function (o) { return o.status !== "Đã hủy"; })
                        .reduce(function (s, o) { return s + o.total; }, 0);
  const cards = [
    ["Sản phẩm", products.length],
    ["Tổng đơn hàng", orders.length],
    ["Đơn chờ xác nhận", orders.filter(function (o) { return o.status === "Chờ xác nhận"; }).length],
    ["Khách hàng", getData(KEY.users).filter(function (u) { return u.role === "customer"; }).length],
    ["Sắp hết hoặc hết hàng (còn 5 trở xuống)", products.filter(function (p) { return stockOf(p) <= 5; }).length],
    ["Doanh thu (không tính đơn hủy)", formatPrice(revenue)]
  ];
  document.getElementById("stats").innerHTML = cards.map(function (c) {
    return '<div class="stat"><p>' + c[0] + "</p><b>" + c[1] + "</b></div>";
  }).join("");
}

/* ===== KHỐI 4: QUẢN LÝ SẢN PHẨM (thêm, sửa, xóa) ===== */
function renderProducts() {
  const brands = getData(KEY.brands);
  const term = searchTerm("products");
  const rows = getData(KEY.products).filter(function (p) {
    const b = brandOf(p, brands);
    return matchesTerm(term, [p.name, catName(p.categoryId), b ? b.name : "", p.power]);
  }).map(function (p) {
    const b = brandOf(p, brands);
    const s = stockOf(p);
    const stockClass = s === 0 ? "stock-out" : (s <= 5 ? "stock-low" : "");   // đỏ nếu hết, cam nếu sắp hết
    const thumb = hasImage(p) ? '<img class="mini" src="' + esc(p.image) + '" alt="">' : "—";
    return "<tr><td>" + thumb + "</td><td>" + esc(p.name) + "</td><td>" + esc(catName(p.categoryId)) + "</td><td>" +
      (b ? esc(b.name) : "—") + "</td><td>" + formatPrice(p.price) + "</td><td>" + esc(p.power) + "</td>" +
      '<td class="' + stockClass + '">' + s + "</td>" +
      "<td>" + (p.featured === true ? '<span class="tag-feat">★ Nổi bật</span>' : "—") + "</td>" +
      '<td class="act"><button type="button" data-act="p-edit" data-id="' + p.id + '">Sửa</button>' +
      '<button type="button" class="danger" data-act="p-del" data-id="' + p.id + '">Xóa</button></td></tr>';
  });
  document.getElementById("tbl-products").innerHTML =
    tableHtml(["Ảnh", "Tên sản phẩm", "Danh mục", "Thương hiệu", "Giá", "Công suất", "Tồn kho", "Trang chủ", ""], rows, !!term);
}
function optionList(items, selectedId) {
  return items.map(function (i) {
    return '<option value="' + i.id + '"' + (i.id === selectedId ? " selected" : "") + ">" + esc(i.name) + "</option>";
  }).join("");
}
let formImage = "";   // ảnh đang chọn trong form sản phẩm (data URL); "" = chưa có ảnh (dùng hình quạt mặc định)
function openProductForm(id) {
  editingId = id;
  const brands = getData(KEY.brands);
  const p = id ? getData(KEY.products).find(function (x) { return x.id === id; })
               : { name: "", categoryId: "", brandId: "", power: "", price: "", oldPrice: 0, stock: 10, desc: "", featured: false };
  if (!p) { closeModal(); renderProducts(); return showToast("Sản phẩm không còn tồn tại (có thể đã bị xóa ở tab khác)"); }
  formImage = hasImage(p) ? p.image : "";
  const curBrand = p.brandId || (id && brandOf(p, brands) ? brandOf(p, brands).id : "");

  openModal(id ? "Sửa sản phẩm" : "Thêm sản phẩm",
    '<form id="product-form" class="pform">' +
    '<label>Tên sản phẩm <input id="f-name" type="text" required value="' + esc(p.name) + '"></label>' +
    '<div class="row2"><label>Danh mục <select id="f-cat" required>' + optionList(getData(KEY.categories), p.categoryId) + "</select></label>" +
    '<label>Thương hiệu <select id="f-brand"><option value="">(Không có)</option>' + optionList(brands, curBrand) + "</select></label></div>" +
    '<div class="row2"><label>Giá bán (đ) <input id="f-price" type="number" min="1000" required value="' + p.price + '"></label>' +
    '<label>Giá cũ (đ, nhập 0 nếu không có) <input id="f-old" type="number" min="0" value="' + (p.oldPrice || 0) + '"></label></div>' +
    '<div class="row2"><label>Công suất <input id="f-power" type="text" placeholder="VD: 55W" required value="' + esc(p.power) + '"></label>' +
    '<label>Số lượng tồn kho <input id="f-stock" type="number" min="0" max="9999" required value="' + stockOf(p) + '"></label></div>' +
    '<label>Mô tả <textarea id="f-desc" rows="3">' + esc(p.desc || "") + "</textarea></label>" +
    '<div class="img-field"><span>Ảnh sản phẩm (không bắt buộc)</span><div class="img-row">' +
      '<div id="f-img-preview" class="img-preview"></div>' +
      '<div class="img-actions"><input id="f-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif">' +
      '<button id="f-img-remove" type="button" class="btn-line">Bỏ ảnh</button></div></div></div>' +
    '<label class="check"><input id="f-featured" type="checkbox"' + (p.featured === true ? " checked" : "") +
      '> Hiển thị ở mục "Sản phẩm nổi bật" trên trang chủ</label>' +
    '<p id="f-msg" class="msg"></p><button class="btn-save" type="submit">Lưu sản phẩm</button></form>');
  document.getElementById("product-form").addEventListener("submit", saveProduct);
  document.getElementById("f-image").addEventListener("change", function (e) {
    const file = e.target.files[0];
    if (!file) return;
    shrinkImage(file, function (dataUrl) {
      formImage = dataUrl;
      renderFormImage();
      setMsg("f-msg", "", true);
    }, function (err) { setMsg("f-msg", err, false); e.target.value = ""; });
  });
  document.getElementById("f-img-remove").addEventListener("click", function () {
    formImage = "";
    document.getElementById("f-image").value = "";
    renderFormImage();
  });
  renderFormImage();
}
function renderFormImage() {
  document.getElementById("f-img-preview").innerHTML = formImage
    ? '<img src="' + esc(formImage) + '" alt="Ảnh xem trước">' : "Chưa có ảnh (dùng hình quạt mặc định)";
  document.getElementById("f-img-remove").classList.toggle("hidden", !formImage);
}
// Thu nhỏ ảnh về tối đa 600px rồi nén JPEG để lưu vào localStorage (dung lượng có hạn, thường ~5MB cho cả website)
const IMG_MAX_SIDE = 600;
function shrinkImage(file, done, fail) {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return fail("Chỉ nhận ảnh PNG, JPG, WEBP hoặc GIF.");
  if (file.size > 5 * 1024 * 1024) return fail("Ảnh quá lớn (tối đa 5MB).");
  const reader = new FileReader();
  reader.onerror = function () { fail("Không đọc được file ảnh."); };
  reader.onload = function () {
    const img = new Image();
    img.onerror = function () { fail("File này không phải ảnh hợp lệ."); };
    img.onload = function () {
      const scale = Math.min(1, IMG_MAX_SIDE / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";                // nền trắng để ảnh PNG trong suốt không bị đen khi chuyển sang JPEG
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      done(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
function saveProduct(e) {
  e.preventDefault();
  const price = parseInt(document.getElementById("f-price").value, 10);
  const oldPrice = parseInt(document.getElementById("f-old").value, 10) || 0;
  const stock = parseInt(document.getElementById("f-stock").value, 10);
  if (oldPrice && oldPrice <= price) return setMsg("f-msg", "Giá cũ phải lớn hơn giá bán (hoặc nhập 0).", false);
  if (isNaN(stock) || stock < 0) return setMsg("f-msg", "Số lượng tồn kho phải từ 0 trở lên.", false);

  const name = document.getElementById("f-name").value.trim();
  if (!name) return setMsg("f-msg", "Vui lòng nhập tên sản phẩm.", false);   // BUG-07: chuỗi toàn khoảng trắng không hợp lệ

  const data = {
    name: name,
    categoryId: document.getElementById("f-cat").value,
    brandId: document.getElementById("f-brand").value,
    power: document.getElementById("f-power").value.trim(),
    price: price, oldPrice: oldPrice, stock: stock,
    desc: document.getElementById("f-desc").value.trim(),
    featured: document.getElementById("f-featured").checked,
    image: formImage
  };
  const products = getData(KEY.products);
  if (editingId) {
    const i = products.findIndex(function (x) { return x.id === editingId; });
    if (i === -1) {                                   // BUG-09: sản phẩm đã bị xóa ở tab khác khi form còn mở
      closeModal(); renderProducts();
      return showToast("Sản phẩm không còn tồn tại, chưa lưu được thay đổi");
    }
    products[i] = Object.assign(products[i], data);   // giữ nguyên id, chỉ cập nhật các trường
    if (!formImage) delete products[i].image;         // bỏ ảnh thì xóa luôn trường image cho gọn dữ liệu
  } else {
    data.id = "p" + Date.now();
    if (!formImage) delete data.image;
    products.push(data);
  }
  try { setData(KEY.products, products); }
  catch (err) { return setMsg("f-msg", "Không lưu được: bộ nhớ trình duyệt đã đầy. Hãy chọn ảnh nhỏ hơn hoặc xóa bớt dữ liệu.", false); }
  closeModal();
  renderProducts();
  showToast("Đã lưu sản phẩm");
}
function deleteProduct(id) {
  if (!confirm("Xóa sản phẩm này?")) return;
  setData(KEY.products, getData(KEY.products).filter(function (p) { return p.id !== id; }));
  renderProducts();
  showToast("Đã xóa sản phẩm");
}

/* ===== KHỐI 5: QUẢN LÝ DANH MỤC ===== */
function renderCategories() {
  const products = getData(KEY.products);
  const rows = getData(KEY.categories).map(function (c) {
    const n = products.filter(function (p) { return p.categoryId === c.id; }).length;
    return "<tr><td>" + esc(c.name) + "</td><td>" + n + " sản phẩm</td>" +
      '<td class="act"><button type="button" data-act="c-edit" data-id="' + c.id + '">Đổi tên</button>' +
      '<button type="button" class="danger" data-act="c-del" data-id="' + c.id + '">Xóa</button></td></tr>';
  });
  document.getElementById("tbl-categories").innerHTML = tableHtml(["Tên danh mục", "Số sản phẩm", ""], rows);
}
// Tên danh mục đã có chưa (so sánh đã cắt khoảng trắng, không phân biệt hoa thường), bỏ qua danh mục có id = exceptId
function categoryNameTaken(name, cats, exceptId) {
  const key = name.trim().toLowerCase();
  return cats.some(function (c) { return c.id !== exceptId && c.name.trim().toLowerCase() === key; });
}
function addCategory(e) {
  e.preventDefault();
  const input = document.getElementById("cat-name");
  const name = input.value.trim();
  const cats = getData(KEY.categories);
  if (!name) return showToast("Vui lòng nhập tên danh mục");                 // BUG-07
  if (categoryNameTaken(name, cats, null)) return showToast("Danh mục \"" + name + "\" đã có");   // BUG-08
  cats.push({ id: "cat" + Date.now(), name: name });
  setData(KEY.categories, cats);
  input.value = "";
  renderCategories();
  showToast("Đã thêm danh mục");
}
function renameCategory(id) {
  const cats = getData(KEY.categories);
  const c = cats.find(function (x) { return x.id === id; });
  if (!c) { renderCategories(); return showToast("Danh mục không còn tồn tại"); }   // BUG-09
  const name = prompt("Tên mới của danh mục:", c.name);
  if (name === null) return;                                // bấm Hủy: không làm gì
  if (!name.trim()) return showToast("Tên danh mục không được để trống");
  if (categoryNameTaken(name, cats, id)) return showToast("Danh mục \"" + name.trim() + "\" đã có");
  c.name = name.trim();
  setData(KEY.categories, cats);
  renderCategories();
  showToast("Đã đổi tên danh mục");                         // BUG-15
}
function deleteCategory(id) {
  const used = getData(KEY.products).filter(function (p) { return p.categoryId === id; }).length;
  if (used > 0) return alert("Không thể xóa: còn " + used + " sản phẩm thuộc danh mục này.");
  if (!confirm("Xóa danh mục này?")) return;
  setData(KEY.categories, getData(KEY.categories).filter(function (c) { return c.id !== id; }));
  renderCategories();
  showToast("Đã xóa danh mục");                             // BUG-15
}

/* ===== KHỐI 6: QUẢN LÝ ĐƠN HÀNG (xem chi tiết, đổi trạng thái) ===== */
function renderOrders() {
  const term = searchTerm("orders");
  const rows = getData(KEY.orders).slice().reverse().filter(function (o) {   // đơn mới nhất lên đầu
    return matchesTerm(term, [o.id, o.receiver, o.phone, o.status]);
  }).map(function (o) {
    // Ô chọn chỉ liệt kê trạng thái hiện tại + các trạng thái được phép chuyển tới; trạng thái cuối thì khóa ô chọn
    const next = NEXT_STATUS[o.status] || [];
    const opts = [o.status].concat(next).map(function (s) {
      return "<option" + (s === o.status ? " selected" : "") + ">" + esc(s) + "</option>";
    }).join("");
    return "<tr><td>" + o.id + "</td><td>" + esc(o.receiver) + "</td><td>" + esc(o.phone) + "</td><td>" +
      formatPrice(o.total) + "</td><td>" + new Date(o.createdAt).toLocaleString("vi-VN") + "</td>" +
      '<td><select class="status" data-order="' + o.id + '"' + (next.length === 0 ? " disabled" : "") + ">" + opts + "</select></td>" +
      '<td class="act"><button type="button" data-act="o-view" data-id="' + o.id + '">Chi tiết</button></td></tr>';
  });
  document.getElementById("tbl-orders").innerHTML =
    tableHtml(["Mã đơn", "Người nhận", "SĐT", "Tổng tiền", "Ngày đặt", "Trạng thái", ""], rows, !!term);
}
function handleStatusChange(e) {
  const sel = e.target.closest("select[data-order]");
  if (!sel) return;
  const orders = getData(KEY.orders);
  const o = orders.find(function (x) { return x.id === sel.dataset.order; });
  if (!o) { renderOrders(); return showToast("Đơn hàng không còn tồn tại (có thể đã thay đổi ở tab khác)"); }
  const willCancel = sel.value === "Đã hủy";

  // Kiểm tra lại luồng trạng thái (phòng khi dữ liệu đã đổi ở tab khác hoặc ô chọn bị sửa tay)
  if ((NEXT_STATUS[o.status] || []).indexOf(sel.value) === -1) {
    renderOrders();                                          // trả ô chọn về trạng thái hiện tại
    return showToast("Không thể chuyển đơn từ \"" + o.status + "\" sang \"" + sel.value + "\"");
  }
  // Hủy đơn đã trừ kho lúc đặt (stockDeducted) thì hoàn lại kho
  if (o.stockDeducted && willCancel) applyStock(o.items, +1);

  o.status = sel.value;
  setData(KEY.orders, orders);
  renderOrders();                                            // vẽ lại để ô chọn cập nhật các bước tiếp theo
  showToast("Đã cập nhật trạng thái đơn " + o.id);
}
function viewOrder(id) {
  const o = getData(KEY.orders).find(function (x) { return x.id === id; });
  if (!o) { renderOrders(); return showToast("Đơn hàng không còn tồn tại"); }
  const items = o.items.map(function (i) {
    return "<tr><td>" + esc(i.name) + "</td><td>" + i.qty + "</td><td>" + formatPrice(i.price * i.qty) + "</td></tr>";
  }).join("");
  openModal("Đơn hàng " + o.id,
    '<div class="order-info"><p><b>Người nhận:</b> ' + esc(o.receiver) + " – " + esc(o.phone) + "</p>" +
    "<p><b>Địa chỉ:</b> " + esc(o.address) + "</p>" +
    "<p><b>Thanh toán:</b> " + esc(o.payment) + "</p>" +
    "<p><b>Ghi chú:</b> " + (o.note ? esc(o.note) : "—") + "</p></div>" +
    '<div class="table-wrap"><table>' + tableHtml(["Sản phẩm", "SL", "Thành tiền"], [items]) + "</table></div>" +
    '<p style="margin-top:12px"><b>Tổng cộng: ' + formatPrice(o.total) + "</b></p>");
}

/* ===== KHỐI 7: QUẢN LÝ NGƯỜI DÙNG (xem, xóa khách hàng) ===== */
function renderUsers() {
  const orders = getData(KEY.orders);
  const term = searchTerm("users");
  const rows = getData(KEY.users).filter(function (u) {
    return matchesTerm(term, [u.fullName, u.email, u.phone]);
  }).map(function (u) {
    const n = orders.filter(function (o) { return o.userId === u.id; }).length;
    const action = u.role === "admin" ? "" :
      '<button type="button" class="danger" data-act="u-del" data-id="' + u.id + '">Xóa</button>';
    return "<tr><td>" + esc(u.fullName) + "</td><td>" + esc(u.email) + "</td><td>" + esc(u.phone) + "</td><td>" +
      (u.role === "admin" ? "Quản trị viên" : "Khách hàng") + "</td><td>" + n + '</td><td class="act">' + action + "</td></tr>";
  });
  document.getElementById("tbl-users").innerHTML =
    tableHtml(["Họ tên", "Email", "SĐT", "Vai trò", "Số đơn", ""], rows, !!term);
}
function deleteUser(id) {
  if (!confirm("Xóa tài khoản này? Các đơn hàng đã đặt vẫn được giữ lại.")) return;
  setData(KEY.users, getData(KEY.users).filter(function (u) { return u.id !== id; }));
  localStorage.removeItem(KEY.cart + "_" + id);     // xóa luôn giỏ hàng riêng của tài khoản này
  renderUsers();
  showToast("Đã xóa tài khoản");
}

/* ===== KHỐI 8: QUẢN LÝ LIÊN HỆ (xem, đánh dấu đã xử lý, xóa) ===== */
function renderContacts() {
  const term = searchTerm("contacts");
  const rows = getData(KEY.contacts).slice().reverse().filter(function (m) {   // tin mới nhất lên đầu
    return matchesTerm(term, [m.name, m.email, m.phone, m.topic, m.status]);
  }).map(function (m) {
    return "<tr><td>" + new Date(m.createdAt).toLocaleString("vi-VN") + "</td><td>" + esc(m.name) + "</td><td>" +
      esc(m.email) + " · " + esc(m.phone) + "</td><td>" + esc(m.topic) + "</td><td>" +
      (m.status === "Mới" ? "<b>Mới</b>" : esc(m.status)) + "</td>" +
      '<td class="act"><button type="button" data-act="m-view" data-id="' + m.id + '">Xem</button>' +
      '<button type="button" class="danger" data-act="m-del" data-id="' + m.id + '">Xóa</button></td></tr>';
  });
  document.getElementById("tbl-contacts").innerHTML =
    tableHtml(["Ngày gửi", "Họ tên", "Liên hệ", "Chủ đề", "Trạng thái", ""], rows, !!term);
}
function viewContact(id) {
  const m = getData(KEY.contacts).find(function (x) { return x.id === id; });
  const done = m.status === "Đã xử lý";
  openModal("Liên hệ từ " + m.name,
    '<div class="order-info"><p><b>Email:</b> ' + esc(m.email) + "</p>" +
    "<p><b>Số điện thoại:</b> " + esc(m.phone) + "</p>" +
    "<p><b>Chủ đề:</b> " + esc(m.topic) + "</p>" +
    '<p><b>Nội dung:</b></p><p style="white-space:pre-wrap">' + esc(m.message) + "</p></div>" +
    '<button id="toggle-done" class="btn-save" type="button" style="margin-top:12px">' +
    (done ? "Đánh dấu là mới" : "Đánh dấu đã xử lý") + "</button>");
  document.getElementById("toggle-done").addEventListener("click", function () {
    const list = getData(KEY.contacts);
    list.find(function (x) { return x.id === id; }).status = done ? "Mới" : "Đã xử lý";
    setData(KEY.contacts, list);
    closeModal();
    renderContacts();
    showToast("Đã cập nhật trạng thái");
  });
}
function deleteContact(id) {
  if (!confirm("Xóa liên hệ này?")) return;
  setData(KEY.contacts, getData(KEY.contacts).filter(function (m) { return m.id !== id; }));
  renderContacts();
  showToast("Đã xóa liên hệ");
}

/* ===== KHỐI 9: QUẢN LÝ THƯƠNG HIỆU (thêm, sửa, xóa) ===== */
let editingBrandId = null;   // id thương hiệu đang sửa (null = đang thêm mới)
// Đếm số sản phẩm đang thuộc thương hiệu
function brandUsage(brandId) {
  const brands = getData(KEY.brands);
  return getData(KEY.products).filter(function (p) {
    const b = brandOf(p, brands);
    return b && b.id === brandId;
  }).length;
}
function renderBrands() {
  const term = searchTerm("brands");
  const rows = getData(KEY.brands).filter(function (b) {
    return matchesTerm(term, [b.name]);
  }).map(function (b) {
    return '<tr><td><span class="swatch" style="background:' + esc(b.color) + '"></span>' + esc(b.name) + "</td><td>" +
      brandUsage(b.id) + " sản phẩm</td>" +
      '<td class="act"><button type="button" data-act="b-edit" data-id="' + b.id + '">Sửa</button>' +
      '<button type="button" class="danger" data-act="b-del" data-id="' + b.id + '">Xóa</button></td></tr>';
  });
  document.getElementById("tbl-brands").innerHTML = tableHtml(["Thương hiệu", "Số sản phẩm", ""], rows, !!term);
}
function openBrandForm(id) {
  editingBrandId = id;
  const b = id ? getData(KEY.brands).find(function (x) { return x.id === id; }) : { name: "", color: "#17694a" };
  if (!b) return showToast("Thương hiệu không còn tồn tại");
  openModal(id ? "Sửa thương hiệu" : "Thêm thương hiệu",
    '<form id="brand-form" class="pform">' +
    '<label>Tên thương hiệu <input id="bf-name" type="text" maxlength="40" required value="' + esc(b.name) + '"></label>' +
    '<label>Màu chữ hiển thị <input id="bf-color" type="color" value="' + esc(b.color) + '"></label>' +
    '<p id="bf-msg" class="msg"></p><button class="btn-save" type="submit">Lưu thương hiệu</button></form>');
  document.getElementById("brand-form").addEventListener("submit", saveBrand);
}
function saveBrand(e) {
  e.preventDefault();
  const name = document.getElementById("bf-name").value.trim();
  const color = document.getElementById("bf-color").value;
  if (!name) return setMsg("bf-msg", "Vui lòng nhập tên thương hiệu.", false);
  if (!/^#[0-9a-f]{6}$/i.test(color)) return setMsg("bf-msg", "Màu không hợp lệ.", false);
  const brands = getData(KEY.brands);
  const dup = brands.some(function (b) { return b.id !== editingBrandId && foldText(b.name) === foldText(name); });
  if (dup) return setMsg("bf-msg", "Thương hiệu này đã có.", false);

  if (editingBrandId) {
    const b = brands.find(function (x) { return x.id === editingBrandId; });
    if (!b) { closeModal(); renderBrands(); return showToast("Thương hiệu không còn tồn tại"); }
    b.name = name; b.color = color;
  } else {
    brands.push({ id: "b" + Date.now(), name: name, color: color });
  }
  setData(KEY.brands, brands);
  closeModal();
  renderBrands();
  showToast("Đã lưu thương hiệu");
}
function deleteBrand(id) {
  const used = brandUsage(id);
  if (used > 0) return alert("Không thể xóa: còn " + used + " sản phẩm thuộc thương hiệu này.");
  if (!confirm("Xóa thương hiệu này?")) return;
  setData(KEY.brands, getData(KEY.brands).filter(function (b) { return b.id !== id; }));
  renderBrands();
  showToast("Đã xóa thương hiệu");
}

/* ===== KHỐI 10: SAO LƯU / KHÔI PHỤC DỮ LIỆU (xuất, nhập file JSON, đặt lại dữ liệu mẫu) ===== */
const BACKUP_KEYS = ["products", "categories", "brands", "users", "orders", "contacts"];
const BACKUP_LABELS = { products: "sản phẩm", categories: "danh mục", brands: "thương hiệu", users: "người dùng", orders: "đơn hàng", contacts: "liên hệ" };

function renderBackup() {
  document.getElementById("backup-info").textContent = "Dữ liệu hiện có: " + BACKUP_KEYS.map(function (k) {
    return getData(KEY[k]).length + " " + BACKUP_LABELS[k];
  }).join(", ") + ". Phiên bản cấu trúc dữ liệu: v" + (localStorage.getItem(KEY.version) || "?") + ".";
  document.getElementById("backup-msg").textContent = "";
}
function exportData() {
  const data = {};
  BACKUP_KEYS.forEach(function (k) { data[k] = getData(KEY[k]); });
  const payload = { app: "quatshop", version: DATA_VERSION, exportedAt: new Date().toISOString(), data: data };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const two = function (n) { return String(n).padStart(2, "0"); };
  const d = new Date();
  const a = document.createElement("a");
  a.href = url;
  a.download = "quatshop-sao-luu-" + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  setMsg("backup-msg", "Đã xuất file sao lưu: " + a.download, true);
}
// Kiểm tra file nhập: trả về câu báo lỗi, hoặc "" nếu hợp lệ
function validateBackup(obj) {
  if (!obj || obj.app !== "quatshop" || typeof obj.data !== "object" || obj.data === null) {
    return "File không phải bản sao lưu của Quạt Shop.";
  }
  const version = obj.version === undefined ? 0 : Number(obj.version);
  if (!Number.isInteger(version) || version < 0) return "Phiên bản dữ liệu trong file không hợp lệ.";
  if (version > DATA_VERSION) return "File do phiên bản mới hơn tạo ra (v" + version + "), website này chỉ hỗ trợ tới v" + DATA_VERSION + ".";
  const present = BACKUP_KEYS.filter(function (k) { return obj.data[k] !== undefined; });
  if (present.length === 0) return "File không chứa dữ liệu nào.";
  for (let n = 0; n < present.length; n++) {
    const k = present[n];
    const list = obj.data[k];
    if (!Array.isArray(list)) return "Mục \"" + BACKUP_LABELS[k] + "\" trong file phải là một danh sách.";
    for (let i = 0; i < list.length; i++) {
      if (typeof list[i] !== "object" || list[i] === null || Array.isArray(list[i])) return "Mục \"" + BACKUP_LABELS[k] + "\" có dòng không hợp lệ.";
    }
  }
  if (obj.data.products && obj.data.products.some(function (p) { return typeof p.name !== "string" || typeof p.price !== "number"; })) {
    return "Có sản phẩm thiếu tên hoặc giá hợp lệ.";
  }
  if (obj.data.orders && obj.data.orders.some(function (o) { return !Array.isArray(o.items); })) {
    return "Có đơn hàng thiếu danh sách sản phẩm.";
  }
  if (obj.data.users && !obj.data.users.some(function (u) { return u.role === "admin"; })) {
    return "File không có tài khoản quản trị, nhập vào sẽ không ai đăng nhập quản trị được.";
  }
  return "";
}
function importData(file) {
  const reader = new FileReader();
  reader.onerror = function () { setMsg("backup-msg", "Không đọc được file.", false); };
  reader.onload = function () {
    let obj;
    try { obj = JSON.parse(reader.result); }
    catch (err) { return setMsg("backup-msg", "File không phải JSON hợp lệ.", false); }
    const problem = validateBackup(obj);
    if (problem) return setMsg("backup-msg", problem, false);
    if (!confirm("Dữ liệu hiện tại sẽ bị thay bằng dữ liệu trong file \"" + file.name + "\". Tiếp tục?")) return;

    // Ghi dữ liệu; nếu bộ nhớ đầy giữa chừng thì khôi phục lại như cũ
    const keys = BACKUP_KEYS.filter(function (k) { return obj.data[k] !== undefined; });
    const before = {};
    keys.forEach(function (k) { before[k] = localStorage.getItem(KEY[k]); });
    const versionBefore = localStorage.getItem(KEY.version);
    try {
      keys.forEach(function (k) { setData(KEY[k], obj.data[k]); });
      localStorage.setItem(KEY.version, String(obj.version === undefined ? 0 : Number(obj.version)));
      migrateData();                         // đưa dữ liệu cũ lên cấu trúc mới nhất (chung.js)
    } catch (err) {
      keys.forEach(function (k) { if (before[k] === null) localStorage.removeItem(KEY[k]); else localStorage.setItem(KEY[k], before[k]); });
      if (versionBefore === null) localStorage.removeItem(KEY.version); else localStorage.setItem(KEY.version, versionBefore);
      return setMsg("backup-msg", "Không nhập được: bộ nhớ trình duyệt không đủ chỗ. Dữ liệu cũ được giữ nguyên.", false);
    }
    renderBackup();
    setMsg("backup-msg", "Đã nhập dữ liệu từ file \"" + file.name + "\".", true);
    showToast("Đã nhập dữ liệu");
  };
  reader.readAsText(file);
}
function resetAllData() {
  if (!confirm("Xóa TOÀN BỘ dữ liệu hiện có (sản phẩm, đơn hàng, người dùng, liên hệ...) và nạp lại dữ liệu mẫu? Không thể hoàn tác.")) return;
  resetSampleData();                         // chung.js
  window.location.reload();                  // tải lại để kiểm tra lại quyền admin với dữ liệu mới
}
