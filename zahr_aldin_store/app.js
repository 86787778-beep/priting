
const WHATSAPP_NUMBER = "905387044729";
const CART_KEY = "zahr_aldin_cart_v2";

const $ = id => document.getElementById(id);
const money = value =>
  new Intl.NumberFormat("ar-SY").format(Number(value) || 0) + " ل.س";

const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

const escapeAttr = escapeHtml;

let products = [];
let categoryItems = [];
let cart = [];

try {
  cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
  if (!Array.isArray(cart)) cart = [];
} catch {
  cart = [];
}

let supabaseClient = null;
let currentUser = null;
let backendReady = false;

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2400);
}

function configured() {
  return window.SUPABASE_URL &&
    window.SUPABASE_ANON_KEY &&
    !window.SUPABASE_URL.includes("ضع_") &&
    !window.SUPABASE_ANON_KEY.includes("ضع_");
}

/* الاتصال بقاعدة البيانات */
async function initBackend() {
  if (!configured() || !window.supabase) {
    $("backendNotice").textContent =
      "لوحة الإدارة المشتركة غير مفعّلة. تحقق من إعدادات Supabase.";
    return;
  }

  try {
    supabaseClient = window.supabase.createClient(
      window.SUPABASE_URL,
      window.SUPABASE_ANON_KEY
    );

    backendReady = true;

    const { data: { session } } =
      await supabaseClient.auth.getSession();

    currentUser = session?.user || null;

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      updateAdminState();
    });

    await loadCategories();
    await loadProducts();

    $("backendNotice").textContent =
      "اتصال قاعدة البيانات جاهز. سجّل الدخول بحساب المدير لإدارة المتجر.";

    updateAdminState();

  } catch (err) {
    console.error("Supabase connection error:", err);
    $("backendNotice").textContent =
      "تعذر الاتصال بقاعدة البيانات. تحقق من إعدادات Supabase.";
  }
}

/* تحميل الأقسام */
async function loadCategories() {
  if (!backendReady) return;

  const { data, error } = await supabaseClient
    .from("categories")
    .select("*")
    .order("id");

  if (error) {
    console.error("Load categories error:", error);
    toast("تعذر تحميل الأقسام");
    return;
  }

  categoryItems = data || [];

  renderCategories();
  renderFilter();
  renderProductCategorySelect();

  if (currentUser) renderAdminCategories();
}

/* تحميل المنتجات */
async function loadProducts() {
  if (!backendReady) return;

  const { data, error } = await supabaseClient
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Load products error:", error);
    toast("تعذر تحميل المنتجات");
    return;
  }

  products = data || [];
  renderAll();

  if (currentUser) renderAdminList();
}

/* السلة */
function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  renderCartCount();
}

function renderCartCount() {
  $("cartCount").textContent =
    cart.reduce((n, x) => n + x.qty, 0);
}

function renderCart() {
  cart = cart.filter(x =>
    products.some(p => String(p.id) === String(x.id))
  );

  $("cartItems").innerHTML = cart.length
    ? cart.map(x => {
        const p = products.find(y => String(y.id) === String(x.id));

        return `<div class="cart-row">
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <small>${money(p.price)} × ${x.qty}</small>
          </div>
          <div class="qty-controls">
            <button data-qty="${escapeAttr(x.id)}" data-step="-1">−</button>
            <b>${x.qty}</b>
            <button data-qty="${escapeAttr(x.id)}" data-step="1">+</button>
          </div>
        </div>`;
      }).join("")
    : '<p class="muted" style="padding:25px;text-align:center">السلة فارغة حالياً.</p>';

  const total = cart.reduce((sum, x) => {
    const p = products.find(y => String(y.id) === String(x.id));
    return sum + (p ? Number(p.price) * x.qty : 0);
  }, 0);

  $("cartTotal").textContent = money(total);

  document.querySelectorAll("[data-qty]").forEach(b => {
    b.addEventListener("click", () => {
      const x = cart.find(y => String(y.id) === b.dataset.qty);

      if (!x) return;

      x.qty += Number(b.dataset.step);

      if (x.qty < 1) {
        cart = cart.filter(y => y !== x);
      }

      saveCart();
      renderCart();
    });
  });

  saveCart();
}

function addToCart(id) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;

  const row = cart.find(x => String(x.id) === String(id));

  if (row) row.qty++;
  else cart.push({ id, qty: 1 });

  saveCart();
  renderCart();
  openCart();
  toast("تمت إضافة المنتج إلى السلة");
}

function openCart() {
  $("cartOverlay").hidden = false;
  $("cartDrawer").classList.add("open");
  $("cartDrawer").setAttribute("aria-hidden", "false");
}

function closeCart() {
  $("cartOverlay").hidden = true;
  $("cartDrawer").classList.remove("open");
  $("cartDrawer").setAttribute("aria-hidden", "true");
}

/* إرسال الطلب عبر واتساب */
function sendOrder() {
  if (!cart.length) {
    toast("أضف منتجاً إلى السلة أولاً");
    return;
  }

  const name = $("customerName").value.trim();
  const note = $("customerNote").value.trim();
  let total = 0;

  const lines = cart.map(x => {
    const p = products.find(y => String(y.id) === String(x.id));
    if (!p) return "";

    const sub = Number(p.price) * x.qty;
    total += sub;

    return `• ${p.name} — الكمية: ${x.qty} — ${money(sub)}`;
  }).filter(Boolean);

  let msg =
    `مرحباً، أريد طلب المنتجات التالية من متجر زهر الدين:\n\n` +
    `${lines.join("\n")}\n\nالإجمالي: ${money(total)}`;

  if (name) msg += `\nالاسم: ${name}`;
  if (note) msg += `\nملاحظات: ${note}`;

  msg += "\n\nيرجى تأكيد الطلب والتفاصيل. شكراً لكم.";

  window.open(
    `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,
    "_blank",
    "noopener"
  );
}

/* الأقسام في واجهة المتجر */
function categories() {
  return ["الكل", ...categoryItems.map(c => c.name)];
}

function renderCategories() {
  const cats = categoryItems.map(c => c.name);

  $("categoryList").innerHTML = cats.map(c =>
    `<button class="category-chip" data-category="${escapeAttr(c)}">
      ${escapeHtml(c)}
    </button>`
  ).join("") || '<span class="muted">لا توجد أقسام حالياً.</span>';

  document.querySelectorAll(".category-chip").forEach(b => {
    b.addEventListener("click", () => {
      $("categoryFilter").value = b.dataset.category;
      renderProducts();

      document.querySelectorAll(".category-chip").forEach(x =>
        x.classList.toggle("active", x === b)
      );
    });
  });
}

function renderFilter() {
  const current = $("categoryFilter").value;

  $("categoryFilter").innerHTML =
    '<option value="الكل">كل الأقسام</option>' +
    categoryItems.map(c =>
      `<option value="${escapeAttr(c.name)}">${escapeHtml(c.name)}</option>`
    ).join("");

  $("categoryFilter").value =
    categories().includes(current) ? current : "الكل";
}

/* قائمة اختيار القسم عند إضافة منتج */
function renderProductCategorySelect(selected = "") {
  $("productCategory").innerHTML =
    '<option value="">اختر القسم</option>' +
    categoryItems.map(c =>
      `<option value="${escapeAttr(c.name)}">${escapeHtml(c.name)}</option>`
    ).join("");

  $("productCategory").value = selected;
}

/* عرض المنتجات */
function renderProducts() {
  const query = $("searchInput").value.trim().toLowerCase();
  const cat = $("categoryFilter").value;

  const list = products.filter(p =>
    (cat === "الكل" || p.category === cat) &&
    (`${p.name} ${p.description || ""} ${p.category}`)
      .toLowerCase().includes(query)
  );

  $("productGrid").innerHTML = list.map(p =>
    `<article class="product-card">
      <div class="product-image">
        ${p.image_url
          ? `<img src="${escapeAttr(p.image_url)}" alt="${escapeAttr(p.name)}" onerror="this.remove()">`
          : '<span class="product-placeholder">✦</span>'}
      </div>
      <div class="product-info">
        <span class="category">${escapeHtml(p.category)}</span>
        <h3>${escapeHtml(p.name)}</h3>
        <p>${escapeHtml(p.description || "منتج بطباعة مخصصة من زهر الدين.")}</p>
        <div class="product-bottom">
          <span class="price">${money(p.price)}</span>
          <button class="add-button" data-add="${escapeAttr(p.id)}">
            أضف إلى السلة +
          </button>
        </div>
      </div>
    </article>`
  ).join("");

  $("emptyState").hidden = list.length > 0;

  document.querySelectorAll("[data-add]").forEach(b =>
    b.addEventListener("click", () => addToCart(b.dataset.add))
  );
}

/* إرسال حالة تسجيل الدخول */
function updateAdminState() {
  const logged = !!currentUser;

  $("adminLoginSection").hidden = logged;
  $("adminDashboard").hidden = !logged;

  $("adminIdentity").textContent = logged
    ? `مسجّل الدخول: ${currentUser.email || "المدير"}`
    : "";

  if (logged) {
    renderAdminCategories();
    renderAdminList();
  }
}

function openAdmin() {
  $("adminModal").hidden = false;
  updateAdminState();
}

function closeAdmin() {
  $("adminModal").hidden = true;
  resetForm();
}

function resetForm() {
  $("productForm").reset();
  $("editId").value = "";
  $("saveProduct").textContent = "حفظ المنتج";
  renderProductCategorySelect();
}

/* إدارة الأقسام في لوحة المدير */
function renderAdminCategories() {
  if (!$("adminCategoryList")) return;

  $("adminCategoryList").innerHTML = categoryItems.map(c =>
    `<div class="admin-item">
      <div>
        <strong>${escapeHtml(c.name)}</strong>
      </div>
      <div class="admin-actions">
        <button type="button" data-edit-category="${c.id}">تعديل</button>
        <button type="button" class="delete" data-delete-category="${c.id}">حذف</button>
      </div>
    </div>`
  ).join("") || '<p class="muted">لا توجد أقسام حالياً.</p>';

  document.querySelectorAll("[data-edit-category]").forEach(b => {
    b.addEventListener("click", async () => {
      const id = b.dataset.editCategory;
      const category = categoryItems.find(c => String(c.id) === String(id));

      if (!category) return;

      const newName = prompt("اكتب اسم القسم الجديد:", category.name);

      if (newName === null) return;

      const name = newName.trim();

      if (!name) {
        toast("اكتب اسم القسم");
        return;
      }

      if (name.length > 40) {
        toast("اسم القسم طويل جداً");
        return;
      }

      if (categoryItems.some(c =>
        c.id !== category.id &&
        c.name.toLowerCase() === name.toLowerCase()
      )) {
        toast("هذا القسم موجود مسبقاً");
        return;
      }

      b.disabled = true;

      try {
        const { error } = await supabaseClient
          .from("categories")
          .update({ name })
          .eq("id", id);

        if (error) throw error;

        /* تحديث قسم المنتجات المرتبطة */
        const { error: productsError } = await supabaseClient
          .from("products")
          .update({ category: name })
          .eq("category", category.name);

        if (productsError) {
          console.error("Update product categories error:", productsError);
          toast("تم تعديل اسم القسم، لكن تعذر تحديث بعض المنتجات");
        } else {
          toast("تم تعديل اسم القسم بنجاح");
        }

        await loadCategories();
        await loadProducts();

      } catch (err) {
        console.error("Edit category error:", err);
        alert("تعذر تعديل القسم:\n" + (err.message || String(err)));
      } finally {
        b.disabled = false;
      }
    });
  });

  document.querySelectorAll("[data-delete-category]").forEach(b => {
    b.addEventListener("click", async () => {
      const id = b.dataset.deleteCategory;
      const category = categoryItems.find(c => String(c.id) === String(id));

      if (!category) return;

      const hasProducts = products.some(p => p.category === category.name);

      if (hasProducts) {
        alert("لا يمكن حذف هذا القسم لأنه يحتوي على منتجات. انقل المنتجات إلى قسم آخر أولاً.");
        return;
      }

      if (!confirm(`هل تريد حذف قسم "${category.name}"؟`)) return;

      b.disabled = true;

      try {
        const { data, error } = await supabaseClient
          .from("categories")
          .delete()
          .eq("id", id)
          .select("id");

        if (error) throw error;

        if (!data || data.length === 0) {
          throw new Error("لم يتم حذف القسم. تحقق من صلاحيات المدير.");
        }

        await loadCategories();
        toast("تم حذف القسم بنجاح");

      } catch (err) {
        console.error("Delete category error:", err);
        alert("تعذر حذف القسم:\n" + (err.message || String(err)));
      } finally {
        b.disabled = false;
      }
    });
  });
}

/* إضافة قسم جديد */
$("categoryForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!currentUser || !supabaseClient) {
    toast("سجّل الدخول أولاً");
    return;
  }

  const input = $("newCategoryName");
  const name = input.value.trim();

  if (!name) {
    toast("اكتب اسم القسم");
    return;
  }

  if (name.length > 40) {
    toast("اسم القسم طويل جداً");
    return;
  }

  if (categoryItems.some(c =>
    c.name.toLowerCase() === name.toLowerCase()
  )) {
    toast("هذا القسم موجود مسبقاً");
    return;
  }

  const button = e.submitter;
  if (button) {
    button.disabled = true;
    button.textContent = "جارٍ الإضافة...";
  }

  try {
    const { error } = await supabaseClient
      .from("categories")
      .insert({ name });

    if (error) throw error;

    input.value = "";

    await loadCategories();
    toast("تمت إضافة القسم بنجاح");

  } catch (err) {
    console.error("Add category error:", err);
    alert("تعذر إضافة القسم:\n" + (err.message || String(err)));
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "إضافة القسم";
    }
  }
});

/* عرض المنتجات في لوحة المدير */
async function renderAdminList() {
  $("adminProductList").innerHTML = products.map(p =>
    `<div class="admin-item">
      <div>
        <strong>${escapeHtml(p.name)}</strong>
        <small>${money(p.price)} · ${escapeHtml(p.category)}</small>
      </div>
      <div class="admin-actions">
        <button type="button" data-edit="${escapeAttr(p.id)}">تعديل</button>
        <button type="button" class="delete" data-delete="${escapeAttr(p.id)}">حذف</button>
      </div>
    </div>`
  ).join("") || '<p class="muted">لا توجد منتجات حالياً.</p>';

  document.querySelectorAll("[data-edit]").forEach(b => {
    b.addEventListener("click", () => {
      const p = products.find(x => String(x.id) === b.dataset.edit);
      if (!p) return;

      $("editId").value = p.id;
      $("productName").value = p.name;
      $("productPrice").value = p.price;
      renderProductCategorySelect(p.category);
      $("productDescription").value = p.description || "";
      $("productImageFile").value = "";
      $("saveProduct").textContent = "حفظ التعديلات";
      $("productName").focus();
    });
  });

  document.querySelectorAll("[data-delete]").forEach(b => {
    b.addEventListener("click", async () => {
      const id = b.dataset.delete;

      if (!currentUser || !supabaseClient) {
        alert("يجب تسجيل الدخول بحساب المدير أولاً.");
        return;
      }

      if (!confirm("هل تريد حذف هذا المنتج نهائياً؟")) return;

      b.disabled = true;
      b.textContent = "جارٍ الحذف...";

      try {
        const { data, error } = await supabaseClient
          .from("products")
          .delete()
          .eq("id", id)
          .select("id");

        if (error) throw error;

        if (!data || data.length === 0) {
          throw new Error("لم يتم حذف المنتج. تحقق من صلاحيات الحذف وسياسة RLS.");
        }

        products = products.filter(p => String(p.id) !== String(id));

        renderAll();
        renderAdminList();
        toast("تم حذف المنتج بنجاح");

      } catch (err) {
        console.error("Delete product error:", err);
        alert("تعذر حذف المنتج:\n" + (err.message || String(err)));
      }
    });
  });
}

/* رفع الصور */
async function uploadImage(file) {
  if (!file) return null;

  if (!file.type.startsWith("image/")) {
    throw new Error("الملف المختار ليس صورة");
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error("حجم الصورة يجب ألا يتجاوز 5 ميغابايت");
  }

  const ext = (file.name.split(".").pop() || "jpg")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "") || "jpg";

  const path =
    `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const { error } = await supabaseClient.storage
    .from("product-images")
    .upload(path, file, {
      upsert: false,
      contentType: file.type
    });

  if (error) throw error;

  const { data } = supabaseClient.storage
    .from("product-images")
    .getPublicUrl(path);

  return data.publicUrl;
}

/* حفظ المنتج */
$("productForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!currentUser || !supabaseClient) {
    toast("سجّل الدخول أولاً");
    return;
  }

  const id = $("editId").value;
  const button = $("saveProduct");

  button.disabled = true;
  button.textContent = "جارٍ الحفظ...";

  try {
    const file = $("productImageFile").files[0];
    const existing = products.find(p => String(p.id) === String(id));

    const image_url = file
      ? await uploadImage(file)
      : (existing?.image_url || "");

    const record = {
      name: $("productName").value.trim(),
      price: Number($("productPrice").value),
      category: $("productCategory").value,
      description: $("productDescription").value.trim(),
      image_url
    };

    if (!record.category) {
      throw new Error("اختر قسماً للمنتج");
    }

    const result = id
      ? await supabaseClient.from("products").update(record).eq("id", id)
      : await supabaseClient.from("products").insert(record);

    if (result.error) throw result.error;

    await loadProducts();
    resetForm();
    toast("تم حفظ المنتج بنجاح");

  } catch (err) {
    console.error("Save product error:", err);
    alert("لم يتم حفظ المنتج:\n" + (err.message || String(err)));
  } finally {
    button.disabled = false;
    button.textContent = $("editId").value
      ? "حفظ التعديلات"
      : "حفظ المنتج";
  }
});

/* تسجيل الدخول */
$("adminLoginForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!backendReady) {
    toast("أكمل إعداد Supabase أولاً");
    return;
  }

  const { data, error } = await supabaseClient.auth.signInWithPassword({
    email: $("adminEmail").value.trim(),
    password: $("adminPassword").value
  });

  if (error) {
    console.error("Login error:", error);
    toast("تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.");
    return;
  }

  currentUser = data.user;
  updateAdminState();
  toast("تم تسجيل الدخول");
});

/* تسجيل الخروج */
$("adminLogout").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    toast("تعذر تسجيل الخروج");
    return;
  }

  currentUser = null;
  updateAdminState();
  toast("تم تسجيل الخروج");
});

/* تحديث الواجهة */
function renderAll() {
  renderCategories();
  renderFilter();
  renderProducts();
  renderCartCount();
  renderCart();
}

/* الأحداث */
$("searchInput").addEventListener("input", renderProducts);
$("categoryFilter").addEventListener("change", renderProducts);

$("cartOpen").addEventListener("click", openCart);
$("cartClose").addEventListener("click", closeCart);
$("cartOverlay").addEventListener("click", closeCart);
$("sendOrder").addEventListener("click", sendOrder);

$("adminToggle").addEventListener("click", openAdmin);
$("adminClose").addEventListener("click", closeAdmin);

$("adminModal").addEventListener("click", e => {
  if (e.target === $("adminModal")) closeAdmin();
});

$("cancelEdit").addEventListener("click", resetForm);

$("refreshProducts").addEventListener("click", async () => {
  await loadCategories();
  await loadProducts();
  toast("تم تحديث بيانات المتجر");
});

$("year").textContent = new Date().getFullYear();

/* تشغيل المتجر */
renderAll();
initBackend();
