const WHATSAPP_NUMBER = "905387044729";
const CART_KEY = "zahr_aldin_cart_v2";

const DEMO_PRODUCTS = [
  {id:"demo1",name:"كوب بطباعة مخصصة",price:25000,category:"أكواب",description:"كوب مميز بطباعة صورة أو اسم أو عبارة من اختيارك.",image_url:""},
  {id:"demo2",name:"تيشيرت بطباعة خاصة",price:60000,category:"ملابس",description:"تيشيرت بطباعة تصميمك المفضل، مناسب للهدايا.",image_url:""},
  {id:"demo3",name:"هودي بطباعة حسب الطلب",price:95000,category:"ملابس",description:"تصميم مخصص ولمسة شخصية تناسب ذوقك.",image_url:""},
  {id:"demo4",name:"بوستر مخصص",price:20000,category:"بوسترات",description:"اطبع صورتك أو تصميمك بحجم مناسب للتعليق.",image_url:""},
  {id:"demo5",name:"كرت شخصي",price:15000,category:"كروت",description:"كروت شخصية بتصميم أنيق ومرتب.",image_url:""},
  {id:"demo6",name:"هدية بطباعة صورة",price:35000,category:"هدايا",description:"هدية بطابع خاص تحمل صورة أو ذكرى تحبها.",image_url:""}
];

const $ = id => document.getElementById(id);
const money = value => new Intl.NumberFormat("ar-SY").format(Number(value)||0) + " ل.س";

const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g,c=>({
  "&":"&amp;",
  "<":"&lt;",
  ">":"&gt;",
  '"':"&quot;",
  "'":"&#39;"
}[c]));

const escapeAttr = escapeHtml;

let products = DEMO_PRODUCTS.slice();
let cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
let supabaseClient = null;
let currentUser = null;
let backendReady = false;

function toast(message){
  const el=$("toast");
  el.textContent=message;
  el.classList.add("show");
  setTimeout(()=>el.classList.remove("show"),2400);
}

function configured(){
  return window.SUPABASE_URL &&
    window.SUPABASE_ANON_KEY &&
    !window.SUPABASE_URL.includes("ضع_") &&
    !window.SUPABASE_ANON_KEY.includes("ضع_");
}

async function initBackend(){
  if(!configured() || !window.supabase){
    $("backendNotice").textContent="لوحة الإدارة المشتركة غير مفعّلة بعد. أكمل إعداد Supabase حسب ملف README. المنتجات المعروضة الآن أمثلة توضيحية.";
    return;
  }

  try{
    supabaseClient=window.supabase.createClient(
      window.SUPABASE_URL,
      window.SUPABASE_ANON_KEY
    );

    backendReady=true;

    const {data:{session}}=await supabaseClient.auth.getSession();
    currentUser=session?.user||null;

    supabaseClient.auth.onAuthStateChange((_event,session)=>{
      currentUser=session?.user||null;
      updateAdminState();
    });

    await loadProducts();

    $("backendNotice").textContent="اتصال قاعدة البيانات جاهز. سجّل الدخول بحساب المدير لإدارة المنتجات.";
  }catch(err){
    console.error("Supabase connection error:",err);
    $("backendNotice").textContent="تعذر الاتصال بقاعدة البيانات. تحقق من رابط Supabase ومفتاح النشر وإعدادات SQL.";
  }
}

async function loadProducts(){
  if(!backendReady)return;

  const {data,error}=await supabaseClient
    .from("products")
    .select("*")
    .order("created_at",{ascending:false});

  if(error){
    console.error("Load products error:",error);
    toast("تعذر تحميل المنتجات من قاعدة البيانات");
    return;
  }

  products=data||[];
  renderAll();
}

function saveCart(){
  localStorage.setItem(CART_KEY,JSON.stringify(cart));
  renderCartCount();
}

function categories(){
  return ["الكل",...new Set(products.map(p=>p.category).filter(Boolean))];
}

function renderCategories(){
  const cats=categories().filter(c=>c!=="الكل");

  $("categoryList").innerHTML=cats.map(c=>
    `<button class="category-chip" data-category="${escapeHtml(c)}">${escapeHtml(c)}</button>`
  ).join("")||'<span class="muted">ستظهر الأقسام هنا بعد إضافة المنتجات.</span>';

  document.querySelectorAll(".category-chip").forEach(b=>
    b.addEventListener("click",()=>{
      $("categoryFilter").value=b.dataset.category;
      renderProducts();

      document.querySelectorAll(".category-chip").forEach(x=>
        x.classList.toggle("active",x===b)
      );
    })
  );
}

function renderFilter(){
  const current=$("categoryFilter").value;

  $("categoryFilter").innerHTML=
    '<option value="الكل">كل الأقسام</option>'+
    categories().filter(c=>c!=="الكل").map(c=>
      `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`
    ).join("");

  if(categories().includes(current)){
    $("categoryFilter").value=current;
  }
}

function renderProducts(){
  const query=$("searchInput").value.trim().toLowerCase();
  const cat=$("categoryFilter").value;

  const list=products.filter(p=>
    (cat==="الكل"||p.category===cat) &&
    (`${p.name} ${p.description||""} ${p.category}`).toLowerCase().includes(query)
  );

  $("productGrid").innerHTML=list.map(p=>
    `<article class="product-card">
      <div class="product-image">
        ${p.image_url
          ? `<img src="${escapeAttr(p.image_url)}" alt="${escapeAttr(p.name)}" onerror="this.remove()">`
          : '<span class="product-placeholder">✦</span>'}
      </div>
      <div class="product-info">
        <span class="category">${escapeHtml(p.category)}</span>
        <h3>${escapeHtml(p.name)}</h3>
        <p>${escapeHtml(p.description||"منتج بطباعة مخصصة من زهر الدين.")}</p>
        <div class="product-bottom">
          <span class="price">${money(p.price)}</span>
          <button class="add-button" data-add="${p.id}">أضف إلى السلة +</button>
        </div>
      </div>
    </article>`
  ).join("");

  $("emptyState").hidden=list.length>0;

  document.querySelectorAll("[data-add]").forEach(b=>
    b.addEventListener("click",()=>addToCart(b.dataset.add))
  );
}

function addToCart(id){
  const p=products.find(x=>String(x.id)===String(id));
  if(!p)return;

  const row=cart.find(x=>String(x.id)===String(id));

  if(row)row.qty++;
  else cart.push({id,qty:1});

  saveCart();
  renderCart();
  openCart();
  toast("تمت إضافة المنتج إلى السلة");
}
function renderCartCount(){
  $("cartCount").textContent=cart.reduce((n,x)=>n+x.qty,0);
}

function renderCart(){
  cart=cart.filter(x=>products.some(p=>String(p.id)===String(x.id)));

  $("cartItems").innerHTML=cart.length
    ? cart.map(x=>{
        const p=products.find(y=>String(y.id)===String(x.id));
        return `<div class="cart-row">
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <small>${money(p.price)} × ${x.qty}</small>
          </div>
          <div class="qty-controls">
            <button data-qty="${x.id}" data-step="-1">−</button>
            <b>${x.qty}</b>
            <button data-qty="${x.id}" data-step="1">+</button>
          </div>
        </div>`;
      }).join("")
    : '<p class="muted" style="padding:25px;text-align:center">السلة فارغة حالياً.</p>';

  const total=cart.reduce((sum,x)=>{
    const p=products.find(y=>String(y.id)===String(x.id));
    return sum+(p ? Number(p.price)*x.qty : 0);
  },0);

  $("cartTotal").textContent=money(total);

  document.querySelectorAll("[data-qty]").forEach(b=>
    b.addEventListener("click",()=>{
      const x=cart.find(y=>String(y.id)===b.dataset.qty);

      if(x){
        x.qty+=Number(b.dataset.step);

        if(x.qty<1){
          cart=cart.filter(y=>y!==x);
        }

        saveCart();
        renderCart();
      }
    })
  );

  saveCart();
}

function openCart(){
  $("cartOverlay").hidden=false;
  $("cartDrawer").classList.add("open");
  $("cartDrawer").setAttribute("aria-hidden","false");
}

function closeCart(){
  $("cartOverlay").hidden=true;
  $("cartDrawer").classList.remove("open");
  $("cartDrawer").setAttribute("aria-hidden","true");
}

function sendOrder(){
  if(!cart.length){
    toast("أضف منتجاً إلى السلة أولاً");
    return;
  }

  const name=$("customerName").value.trim();
  const note=$("customerNote").value.trim();
  let total=0;

  const lines=cart.map(x=>{
    const p=products.find(y=>String(y.id)===String(x.id));
    const sub=Number(p.price)*x.qty;
    total+=sub;
    return `• ${p.name} — الكمية: ${x.qty} — ${money(sub)}`;
  });

  let msg=`مرحباً، أريد طلب المنتجات التالية من متجر زهر الدين:\n\n${lines.join("\n")}\n\nالإجمالي: ${money(total)}`;

  if(name)msg+=`\nالاسم: ${name}`;
  if(note)msg+=`\nملاحظات: ${note}`;

  msg+="\n\nيرجى تأكيد الطلب والتفاصيل. شكراً لكم.";

  window.open(
    `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,
    "_blank",
    "noopener"
  );
}

function updateAdminState(){
  const logged=!!currentUser;

  $("adminLoginSection").hidden=logged;
  $("adminDashboard").hidden=!logged;
  $("adminIdentity").textContent=logged
    ? `مسجّل الدخول: ${currentUser.email||"المدير"}`
    : "";

  if(logged)renderAdminList();
}

function openAdmin(){
  $("adminModal").hidden=false;
  updateAdminState();
}

function closeAdmin(){
  $("adminModal").hidden=true;
  resetForm();
}

function resetForm(){
  $("productForm").reset();
  $("editId").value="";
  $("saveProduct").textContent="حفظ المنتج";
}

/* إدارة المنتجات: عرض وتعديل وحذف */
async function renderAdminList(){
  $("adminProductList").innerHTML=products.map(p=>
    `<div class="admin-item">
      <div>
        <strong>${escapeHtml(p.name)}</strong>
        <small>${money(p.price)} · ${escapeHtml(p.category)}</small>
      </div>
      <div class="admin-actions">
        <button data-edit="${p.id}">تعديل</button>
        <button class="delete" data-delete="${p.id}">حذف</button>
      </div>
    </div>`
  ).join("")||'<p class="muted">لا توجد منتجات حالياً.</p>';

  document.querySelectorAll("[data-edit]").forEach(b=>
    b.addEventListener("click",()=>{
      const p=products.find(x=>String(x.id)===b.dataset.edit);
      if(!p)return;

      $("editId").value=p.id;
      $("productName").value=p.name;
      $("productPrice").value=p.price;
      $("productCategory").value=p.category;
      $("productDescription").value=p.description||"";
      $("productImageFile").value="";
      $("saveProduct").textContent="حفظ التعديلات";
      $("productName").focus();
    })
  );

  document.querySelectorAll("[data-delete]").forEach(b=>
    b.addEventListener("click",async()=>{
      const id=b.dataset.delete;

      if(!currentUser || !supabaseClient){
        alert("يجب تسجيل الدخول بحساب المدير أولاً.");
        return;
      }

      if(!confirm("هل تريد حذف هذا المنتج نهائياً؟"))return;

      b.disabled=true;
      b.textContent="جارٍ الحذف...";

      try{
        const {data,error}=await supabaseClient
          .from("products")
          .delete()
          .eq("id",id)
          .select("id");

        if(error){
          console.error("Delete error:",error);
          alert("تعذر حذف المنتج:\n"+error.message);
          return;
        }

        if(!data || data.length===0){
          alert("لم يتم حذف أي صف. تحقق من صلاحيات الحذف وسياسة RLS في Supabase.");
          return;
        }

        products=products.filter(p=>String(p.id)!==String(id));
        renderAll();
        renderAdminList();
        toast("تم حذف المنتج بنجاح");

      }catch(err){
        console.error("Delete exception:",err);
        alert("حدث خطأ أثناء الحذف:\n"+(err.message||String(err)));
      }finally{
        b.disabled=false;
        b.textContent="حذف";
      }
    })
  );
}

async function uploadImage(file){
  if(!file)return null;

  if(!file.type.startsWith("image/")){
    throw new Error("الملف المختار ليس صورة");
  }

  if(file.size>5*1024*1024){
    throw new Error("حجم الصورة يجب ألا يتجاوز 5 ميغابايت");
  }

  const ext=(file.name.split(".").pop()||"jpg")
    .toLowerCase()
    .replace(/[^a-z0-9]/g,"")||"jpg";

  const path=`${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const {error}=await supabaseClient.storage
    .from("product-images")
    .upload(path,file,{upsert:false,contentType:file.type});

  if(error)throw error;

  const {data}=supabaseClient.storage
    .from("product-images")
    .getPublicUrl(path);

  return data.publicUrl;
}

$("productForm").addEventListener("submit",async e=>{
  e.preventDefault();

  if(!currentUser||!supabaseClient){
    toast("سجّل الدخول أولاً");
    return;
  }

  const id=$("editId").value;
  const button=$("saveProduct");

  button.disabled=true;
  button.textContent="جارٍ الحفظ...";

  try{
    const file=$("productImageFile").files[0];
    const existing=products.find(p=>String(p.id)===String(id));

    const image_url=file
      ? await uploadImage(file)
      : (existing?.image_url||"");

    const record={
      name:$("productName").value.trim(),
      price:Number($("productPrice").value),
      category:$("productCategory").value.trim(),
      description:$("productDescription").value.trim(),
      image_url
    };

    const result=id
      ? await supabaseClient.from("products").update(record).eq("id",id)
      : await supabaseClient.from("products").insert(record);

    if(result.error)throw result.error;

    await loadProducts();
    renderAdminList();
    resetForm();
    toast("تم حفظ المنتج ونشره في المتجر");

  }catch(err){
    console.error("Save product error:",err);
    alert("لم يتم حفظ المنتج:\n"+(err.message||String(err)));
  }finally{
    button.disabled=false;
    button.textContent=$("editId").value
      ? "حفظ التعديلات"
      : "حفظ المنتج";
  }
});

$("adminLoginForm").addEventListener("submit",async e=>{
  e.preventDefault();

  if(!backendReady){
    toast("أكمل إعداد Supabase أولاً");
    return;
  }

  const {data,error}=await supabaseClient.auth.signInWithPassword({
    email:$("adminEmail").value.trim(),
    password:$("adminPassword").value
  });

  if(error){
    console.error("Login error:",error);
    toast("تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.");
    return;
  }

  currentUser=data.user;
  updateAdminState();
  toast("تم تسجيل الدخول");
});

$("adminLogout").addEventListener("click",async()=>{
  const {error}=await supabaseClient.auth.signOut();

  if(error){
    toast("تعذر تسجيل الخروج");
    return;
  }

  currentUser=null;
  updateAdminState();
  toast("تم تسجيل الخروج");
});

function renderAll(){
  renderCategories();
  renderFilter();
  renderProducts();
  renderCartCount();
  renderCart();
}

$("searchInput").addEventListener("input",renderProducts);
$("categoryFilter").addEventListener("change",renderProducts);

$("cartOpen").addEventListener("click",openCart);
$("cartClose").addEventListener("click",closeCart);
$("cartOverlay").addEventListener("click",closeCart);
$("sendOrder").addEventListener("click",sendOrder);

$("adminToggle").addEventListener("click",openAdmin);
$("adminClose").addEventListener("click",closeAdmin);

$("adminModal").addEventListener("click",e=>{
  if(e.target===$("adminModal"))closeAdmin();
});

$("cancelEdit").addEventListener("click",resetForm);

$("refreshProducts").addEventListener("click",async()=>{
  await loadProducts();
  renderAdminList();
  toast("تم تحديث المنتجات");
});

$("year").textContent=new Date().getFullYear();

renderAll();
initBackend();
