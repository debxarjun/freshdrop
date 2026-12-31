const products = [
  {id:'avocado',name:'Avocado, ripe & ready',unit:'2 pieces · India',category:'Fresh produce',price:129,oldPrice:149,badge:'JUST RIGHT',deal:true,img:'photo-1523049673857-eb18f1d7b578'},
  {id:'berries',name:'Sweet strawberries',unit:'250 g · Mahabaleshwar',category:'Fresh produce',price:99,oldPrice:129,badge:'FARM FRESH',deal:true,img:'photo-1464965911861-746a04b4bca6'},
  {id:'milk',name:'Whole milk',unit:'1 litre · Farm fresh',category:'Dairy & eggs',price:69,oldPrice:null,badge:'TODAY'S PICK',deal:false,img:'photo-1563636619-e9143da7973b'},
  {id:'bread',name:'Slow-rise sourdough',unit:'400 g · Baked today',category:'Bakery',price:145,oldPrice:165,badge:'BAKED TODAY',deal:true,img:'photo-1509440159596-0249088772ff'},
  {id:'bananas',name:'Robusta bananas',unit:'6 pieces · Maharashtra',category:'Fresh produce',price:45,oldPrice:null,badge:'LOCAL PICK',deal:false,img:'photo-1571771894821-ce9b6c11b08e'},
  {id:'eggs',name:'Free-range eggs',unit:'6 pieces · Happy hens',category:'Dairy & eggs',price:95,oldPrice:110,badge:'GOOD EGGS',deal:true,img:'photo-1518569656558-1f25e69d93d7'},
  {id:'tomatoes',name:'Cherry tomatoes',unit:'250 g · Sweet & bright',category:'Fresh produce',price:79,oldPrice:null,badge:'IN SEASON',deal:false,img:'photo-1546094096-0df4bcaaa337'},
  {id:'spinach',name:'Baby spinach',unit:'150 g · Washed & ready',category:'Fresh produce',price:49,oldPrice:59,badge:'FARM FRESH',deal:true,img:'photo-1576045057995-568f588f82fb'},
  {id:'coffee',name:'Morning blend coffee',unit:'200 g · Small batch',category:'Pantry',price:289,oldPrice:null,badge:'LOCAL ROAST',deal:false,img:'photo-1447933601403-0c6688de566e'},
  {id:'oats',name:'Creamy rolled oats',unit:'500 g · Whole grain',category:'Pantry',price:119,oldPrice:139,badge:'GOOD MORNING',deal:true,img:'photo-1517673132405-a56a62b18caf'},
  {id:'granola',name:'Honey & almond granola',unit:'300 g · A little crunch',category:'Snacks',price:199,oldPrice:null,badge:'SMALL BATCH',deal:false,img:'photo-1517093157656-b9eccef91cb1'},
  {id:'oliveoil',name:'First press olive oil',unit:'250 ml · Extra virgin',category:'Pantry',price:349,oldPrice:399,badge:'PANTRY LOVE',deal:true,img:'photo-1474979266404-7eaacbcd87c5'}
];

const imageUrl = (id, width=500) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&h=${Math.round(width*.78)}&q=82`;
const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const safeRead = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
let cart = safeRead('freshdrop-cart', {});
let activeCategory = 'All';
let searchTerm = '';
let dealsOnly = false;
let toastTimer;
let trackingInterval;

const productGrid = $('#productGrid');
const cartDrawer = $('#cartDrawer');
const scrim = $('#scrim');
const checkoutModal = $('#checkoutModal');
const trackingModal = $('#trackingModal');

function money(value) { return `₹${value.toLocaleString('en-IN')}`; }
function countItems() { return Object.values(cart).reduce((sum, qty) => sum + qty, 0); }
function subtotal() { return products.reduce((sum, item) => sum + item.price * (cart[item.id] || 0), 0); }
function filteredProducts() {
  const query = searchTerm.trim().toLowerCase();
  return products.filter(item => (activeCategory === 'All' || item.category === activeCategory) && (!dealsOnly || item.deal) && (!query || `${item.name} ${item.unit} ${item.category}`.toLowerCase().includes(query)));
}

function renderProducts() {
  const visible = filteredProducts();
  $('#productCount').textContent = `${visible.length} ${visible.length === 1 ? 'fresh pick' : 'fresh picks'}${dealsOnly ? ' · good deals' : ''}`;
  productGrid.innerHTML = visible.map(item => {
    const quantity = cart[item.id] || 0;
    return `<article class="product-card">
      <div class="product-image" style="background-image:url('${imageUrl(item.img)}')"><span class="product-badge ${item.deal ? 'sale' : ''}">${item.badge}</span></div>
      <div class="product-info"><div class="product-name" title="${item.name}">${item.name}</div><div class="product-subtitle">${item.unit}</div><div class="product-buy-row"><div class="product-price"><b>${money(item.price)}</b>${item.oldPrice ? `<del>${money(item.oldPrice)}</del>` : ''}</div>${quantity ? `<div class="quantity-control"><button data-change="-1" data-id="${item.id}" aria-label="Remove one ${item.name}" type="button">−</button><span>${quantity}</span><button data-change="1" data-id="${item.id}" aria-label="Add one ${item.name}" type="button">+</button></div>` : `<button class="add-button" data-add="${item.id}" type="button">ADD +</button>`}</div></div>
    </article>`;
  }).join('');
  $('#emptySearch').classList.toggle('hidden', visible.length > 0);
  productGrid.classList.toggle('hidden', visible.length === 0);
}

function persistCart() { localStorage.setItem('freshdrop-cart', JSON.stringify(cart)); }
function addItem(id, amount=1) {
  cart[id] = Math.max(0, (cart[id] || 0) + amount);
  if (!cart[id]) delete cart[id];
  persistCart();
  renderProducts();
  renderCart();
  if (amount > 0) showToast(`${products.find(item => item.id === id).name} added to your bag`);
}
function renderCart() {
  const items = products.filter(item => cart[item.id]);
  const count = countItems();
  const total = subtotal();
  $('#cartCount').textContent = count;
  $('#drawerItemCount').textContent = `(${count})`;
  $('#cartSubtotal').textContent = money(total);
  $('#deliveryFee').textContent = total >= 499 ? 'On us ✳' : (total ? money(35) : 'Calculated at checkout');
  $('#checkoutTotal').textContent = money(total + (total && total < 499 ? 35 : 0));
  $('#cartItems').innerHTML = items.map(item => `<div class="cart-line"><div class="cart-thumb" style="background-image:url('${imageUrl(item.img,180)}')"></div><div class="cart-line-details"><b>${item.name}</b><small>${item.unit} · ${money(item.price)}</small></div><div class="cart-line-side"><strong>${money(item.price * cart[item.id])}</strong><div class="cart-quantity"><button data-change="-1" data-id="${item.id}" aria-label="Remove one ${item.name}" type="button">−</button><span>${cart[item.id]}</span><button data-change="1" data-id="${item.id}" aria-label="Add one ${item.name}" type="button">+</button></div></div></div>`).join('');
  $('#cartEmpty').classList.toggle('hidden', count > 0);
  $('#drawerBottom').classList.toggle('hidden', count === 0);
  $('#checkoutSummaryTotal').textContent = money(total + (total < 499 ? 35 : 0));
  $('#checkoutItemSummary').textContent = `${count} ${count === 1 ? 'item' : 'items'} · ${total >= 499 ? 'Delivery on us' : 'Includes ₹35 delivery'}`;
}

function showToast(message) {
  $('#toastMessage').textContent = message;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2300);
}
function openCart() {
  cartDrawer.classList.add('open');
  cartDrawer.setAttribute('aria-hidden', 'false');
  scrim.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeCart() {
  cartDrawer.classList.remove('open');
  cartDrawer.setAttribute('aria-hidden', 'true');
  scrim.classList.remove('open');
  if (!checkoutModal.classList.contains('open')) document.body.style.overflow = '';
}
function openModal(modal) {
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}
function closeModal(modal) {
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (!cartDrawer.classList.contains('open')) document.body.style.overflow = '';
}
function setCategory(category) {
  activeCategory = category;
  $$('.category-pill').forEach(pill => pill.classList.toggle('selected', pill.dataset.category === category));
  renderProducts();
  $('#shop').scrollIntoView({behavior:'smooth',block:'start'});
}
function latestOrder() { return safeRead('freshdrop-order', null); }
function openTracking(order=latestOrder()) {
  if (!order) { showToast('Your next lovely order will show up here.'); return; }
  clearInterval(trackingInterval);
  const elapsed = Math.max(0, Date.now() - order.createdAt);
  const stage = Math.min(3, Math.floor(elapsed / 12000));
  const titles = ['Order confirmed','Picking your fresh things','Your rider is on the way','Delivered with a smile'];
  const copies = ["We're getting your favorites together.",'A little care goes into every bag.','Your delivery is just around the corner.','Hope it makes your day.'];
  $('#orderNumber').textContent = order.number;
  $('#trackingStatusTitle').textContent = titles[stage];
  $('#trackingStatusCopy').textContent = copies[stage];
  $('#trackingEta').textContent = stage === 3 ? 'Just delivered' : stage === 2 ? 'A few minutes' : '12–20 min';
  const timelineCurrent = stage === 0 ? 1 : stage;
  $$('.timeline-step').forEach((step,index) => {
    step.classList.toggle('done', stage === 3 || index < timelineCurrent);
    step.classList.toggle('current', stage < 3 && index === timelineCurrent);
    const icon = $('i', step);
    if (stage === 3 || index < timelineCurrent) icon.textContent = '✓';
    else icon.textContent = String(index + 1);
    const small = $('small', step);
    if (index === 0) small.textContent = 'Just now';
    else if (stage < 3 && index === timelineCurrent) small.textContent = 'In progress';
    else if (stage === 3 || index < timelineCurrent) small.textContent = 'Done';
  });
  openModal(trackingModal);
  trackingInterval = setInterval(() => {
    if (trackingModal.classList.contains('open')) openTracking(order);
    else clearInterval(trackingInterval);
  }, 4000);
}

productGrid.addEventListener('click', event => {
  const add = event.target.closest('[data-add]');
  const change = event.target.closest('[data-change]');
  if (add) addItem(add.dataset.add, 1);
  if (change) addItem(change.dataset.id, Number(change.dataset.change));
});
$('#cartItems').addEventListener('click', event => {
  const change = event.target.closest('[data-change]');
  if (change) addItem(change.dataset.id, Number(change.dataset.change));
});
$('#searchInput').addEventListener('input', event => { searchTerm = event.target.value; renderProducts(); });
$('#categoryPills').addEventListener('click', event => {
  const pill = event.target.closest('[data-category]');
  if (!pill) return;
  dealsOnly = false;
  $('#filterButton').innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="12" cy="18" r="1.5"/></svg> Filter <span>⌄</span>';
  setCategory(pill.dataset.category);
});
$$('.category-nav [data-category]').forEach(link => link.addEventListener('click', () => { dealsOnly = false; setCategory(link.dataset.category); }));
$('#allDealsLink').addEventListener('click', () => { dealsOnly = true; activeCategory = 'All'; $$('.category-pill').forEach(pill => pill.classList.toggle('selected', pill.dataset.category === 'All')); renderProducts(); });
$('#filterButton').addEventListener('click', event => {
  dealsOnly = !dealsOnly;
  activeCategory = 'All';
  searchTerm = '';
  $('#searchInput').value = '';
  $$('.category-pill').forEach(pill => pill.classList.toggle('selected', pill.dataset.category === 'All'));
  event.currentTarget.innerHTML = dealsOnly ? '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="12" cy="18" r="1.5"/></svg> Deals <span>×</span>' : '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="12" cy="18" r="1.5"/></svg> Filter <span>⌄</span>';
  renderProducts();
});
$('#clearSearchButton').addEventListener('click', () => { searchTerm='';activeCategory='All';dealsOnly=false;$('#searchInput').value='';$$('.category-pill').forEach(pill=>pill.classList.toggle('selected',pill.dataset.category==='All'));renderProducts(); });
$('#cartButton').addEventListener('click', openCart);
$('#closeCartButton').addEventListener('click', closeCart);
$('#browseButton').addEventListener('click', () => { closeCart(); $('#shop').scrollIntoView({behavior:'smooth'}); });
scrim.addEventListener('click', closeCart);
$('#checkoutButton').addEventListener('click', () => { if (!countItems()) return; renderCart(); closeCart(); openModal(checkoutModal); });
$$('[data-close-modal]').forEach(button => button.addEventListener('click', () => closeModal(checkoutModal)));
$$('[data-close-tracking]').forEach(button => button.addEventListener('click', () => closeModal(trackingModal)));
checkoutModal.addEventListener('click', event => { if (event.target === checkoutModal) closeModal(checkoutModal); });
trackingModal.addEventListener('click', event => { if (event.target === trackingModal) closeModal(trackingModal); });
$('#editAddressButton').addEventListener('click', () => { const input=$('#addressInput');input.focus();input.select();showToast('Update your drop-off spot here.'); });
$$('.payment-option').forEach(option => option.addEventListener('click', () => { $$('.payment-option').forEach(item=>item.classList.remove('selected'));option.classList.add('selected');$('input',option).checked=true; }));
$('#checkoutForm').addEventListener('submit', event => {
  event.preventDefault();
  if (!countItems()) return;
  const order = {number:`FD-${Math.floor(100000 + Math.random()*899999)}`,createdAt:Date.now(),items:countItems(),total:subtotal()};
  localStorage.setItem('freshdrop-order', JSON.stringify(order));
  cart = {};
  persistCart();
  renderProducts();
  renderCart();
  closeModal(checkoutModal);
  openTracking(order);
});
$('#ordersButton').addEventListener('click', () => openTracking());
$('#locationButton').addEventListener('click', () => showToast('Good news — fresh drops are available in Bandra West.'));
$('#accountButton').addEventListener('click', () => showToast('Welcome back, Aanya. Your favorites are waiting.'));
$('#shareButton').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText('HELLOFRESH — 15% off your first Freshdrop order'); showToast('Your little thank-you code is copied.'); }
  catch { showToast('Share code: HELLOFRESH'); }
});
document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault();$('#searchInput').focus(); }
  if (event.key === 'Escape') { closeCart();closeModal(checkoutModal);closeModal(trackingModal); }
});

renderProducts();
renderCart();
