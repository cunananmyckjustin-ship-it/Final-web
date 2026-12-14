const MESSENGER_PAGE = '61596954512491';

const GCASH_NUMBER = '09816943487';    
const GCASH_NAME = 'Myck Justin Cunanan';      

const SIZE_UPCHARGE = 20;
const SIZE_PRICES = {
  milk:   { '24oz': 75, '28oz': 89 },
  fruit:  { '24oz': 75, '28oz': 89 },
  coffee: { '24oz': 90, '28oz': 100 },
  frappe: { '24oz': 110, '28oz': 125 }   
};

const ADDONS = [
  { name: 'Pearls', price: 15 },
  { name: 'Pudding', price: 15 },
  { name: 'Nata', price: 15 },
  { name: 'Cheesecake', price: 20 }
];

const FRUIT_ADDONS = [
  { name: 'Nata', price: 15 },
  { name: 'Aloe', price: 15 }
];
const COFFEE_ADDONS = [
  { name: 'Ice', price: 5, prefix: 'Add' },
  { name: 'Milk', price: 10, prefix: 'Add' }
];

const FRAPPE_ADDONS = [      
  { name: 'Whipped cream', price: 15 },
  { name: 'Pearls', price: 15 },
  { name: 'Pudding', price: 15 }
];

function addonsFor(cat) {
  if (cat === 'frappe') return FRAPPE_ADDONS;
  if (cat === 'fruit') return FRUIT_ADDONS;
  if (cat === 'coffee') return COFFEE_ADDONS;
  return ADDONS;
}
function addonLabel(a) { return (a.prefix ? a.prefix + ' ' : '') + a.name + ' +₱' + a.price; }

const $ = id => document.getElementById(id);

(function injectUI() {
  ['optDialog', 'orderDialog'].forEach(id => { const old = $(id); if (old) old.remove(); });

  const style = document.createElement('style');
  style.textContent = `
 [hidden]{display:none!important}
dialog{border:0;border-radius:var(--radius,18px);padding:1.5rem;width:min(92vw,440px);background:#fff;color:var(--ink,#2a1a14);box-shadow:0 20px 60px rgba(58,34,24,.35)}
dialog::backdrop{background:rgba(58,34,24,.55)}
dialog h3{font-size:1.6rem;color:var(--brown,#3a2218);margin-bottom:.8rem}
.label{font-weight:700;margin:1rem 0 .4rem}
.choices{display:flex;flex-wrap:wrap;gap:.5rem}
.choice{border:2px solid var(--brown,#3a2218);background:#fff;color:var(--brown,#3a2218);border-radius:999px;padding:.4rem 1rem;font:inherit;font-weight:500;cursor:pointer}
.choice.selected{background:var(--brown,#3a2218);color:var(--milk,#fbf8ff)}
.actions{display:flex;gap:.7rem;justify-content:flex-end;margin-top:1.4rem;flex-wrap:wrap}
.solid,.ghost{border:2px solid var(--brown,#3a2218);border-radius:999px;padding:.6rem 1.4rem;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}
.solid{background:var(--brown,#3a2218);color:var(--milk,#fbf8ff)}
.ghost{background:transparent;color:var(--brown,#3a2218)}
#orderList{list-style:none;display:grid;gap:.6rem;margin-bottom:1rem;max-height:30vh;overflow:auto;padding:0}
#orderList li{display:flex;justify-content:space-between;gap:1rem;padding-bottom:.6rem;border-bottom:1px solid var(--taro,#d9c8f0)}
#orderList small{display:block;color:#5a4640}
.remove{background:none;border:0;color:var(--caramel,#b9772f);font:inherit;font-weight:700;cursor:pointer}
.total{font-weight:700;font-size:1.2rem;margin-bottom:1rem}
dialog label{display:block;font-weight:500;margin-bottom:.8rem}
dialog input,dialog select{display:block;width:100%;margin-top:.25rem;padding:.6rem .8rem;border:2px solid var(--taro,#d9c8f0);border-radius:10px;font:inherit}
.hint{font-size:.9rem;color:#5a4640}
.error{color:#b3261e;font-weight:500;min-height:1.4em}
.order-no{font-family:'Baloo 2',sans-serif;font-size:2.8rem;font-weight:800;color:var(--brown,#3a2218);text-align:center;background:var(--taro,#d9c8f0);border-radius:var(--radius,18px);padding:.5rem;margin:.5rem 0 1rem}
`;
  document.head.appendChild(style);

  const wrap = document.createElement('div');
  wrap.innerHTML = `
<dialog id="optDialog">
  <h3 id="optName"></h3>
  <p class="label">Size</p>
  <div class="choices" id="sizeChoices">
    <button class="choice selected" data-value="24oz">24oz</button>
    <button class="choice" data-value="28oz">28oz</button>
  </div>
  <div id="baseGroup" hidden>
    <p class="label">Base</p>
    <div class="choices" id="baseChoices">
      <button class="choice selected" data-value="Tea-based">Tea-based</button>
      <button class="choice" data-value="Water-based">Water-based</button>
    </div>
  </div>
  <p class="label">Sugar level</p>
  <div class="choices" id="sugarChoices">
    <button class="choice" data-value="0%">0%</button>
    <button class="choice" data-value="30%">30%</button>
    <button class="choice" data-value="50%">50%</button>
    <button class="choice" data-value="70%">70%</button>
    <button class="choice selected" data-value="100%">100%</button>
  </div>
  <p class="label" id="iceLabel">Ice</p>
  <div class="choices" id="iceChoices">
    <button class="choice selected" data-value="Regular Ice">Regular</button>
    <button class="choice" data-value="Less Ice">Less</button>
    <button class="choice" data-value="No Ice">No ice</button>
  </div>
  <p class="label">Add-ons</p>
  <div class="choices" id="addonChoices"></div>
  <div class="actions">
    <button class="ghost" id="optCancel">Cancel</button>
    <button class="solid" id="optConfirm">Add to order</button>
  </div>
</dialog>
<dialog id="orderDialog">
  <div id="orderView">
    <h3>Order summary</h3>
    <p class="preview-no" id="previewNo"></p>
    <ul id="orderList"></ul>
    <p class="total">Total: ₱<span id="orderTotal">0</span></p>
    <label>Name <input id="custName" type="text" autocomplete="name"></label>
    <label>Mobile number <input id="custPhone" type="tel" placeholder="09123456789"></label>
    <label>Pickup time
      <select id="pickup">
        <option value="15 mins">In 15 minutes</option>
        <option value="30 mins">In 30 minutes</option>
        <option value="1 hour">In 1 hour</option>
      </select>
    </label>
    <div id="payBox">
      <p class="label">Payment</p>
      <div class="choices" id="payChoices">
        <button type="button" class="choice selected" data-pay="store">Pay at the store</button>
        <button type="button" class="choice" data-pay="gcash">GCash</button>
      </div>
      <div id="gcashPane" hidden>
        <div class="gcash-card">
          <small>Send your payment to this GCash number</small>
          <b id="gcashNum"></b>
          <span id="gcashName"></span>
          <button type="button" class="ghost" id="gcashCopy">Copy number</button>
        </div>
        <p class="hint" id="gcashInfo"></p>
        <label>GCash reference number <input id="gcashRef" type="text" inputmode="numeric" maxlength="20" placeholder="From your GCash receipt"></label>
      </div>
    </div>
    <p class="hint" id="payHint">Pay at the store when you pick up.</p>
    <p class="error" id="orderError"></p>
    <div class="actions">
      <button class="ghost" id="orderClose">Close</button>
      <button class="solid" id="placeOrder">Place order</button>
    </div>
  </div>
  <div id="doneView" hidden>
    <h3>Order placed!</h3>
    <p class="thanks" id="thanksMsg"></p>
    <div class="ticket">
      <p class="order-no" id="orderNo"></p>
      <ul class="ticket-list" id="ticketList"></ul>
      <p class="ticket-total" id="ticketTotal"></p>
    </div>
    <p id="doneInfo"></p>
    <p class="hint">Tap "Send order on Messenger" so the shop gets your order. Your order is copied too, so if the message box is empty, just paste it.</p>
    <div class="actions">
      <a class="solid" id="msgLink" href="#" target="_blank" rel="noopener">Send order on Messenger</a>
      <button class="ghost" id="copyOrder">Copy order</button>
      <button class="ghost" id="doneClose">Done</button>
    </div>
  </div>
</dialog>`;
  while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
})();

const tabs = document.querySelectorAll('.tab');
const items = document.querySelectorAll('.item');
let currentCat = 'milk';
let searchTerm = '';

const searchWrap = document.createElement('div');
searchWrap.className = 'search';
searchWrap.innerHTML =
  '<input id="menuSearch" type="search" placeholder="Search the menu (example: Matcha)" aria-label="Search the menu" autocomplete="off">';
document.querySelector('.tabs').before(searchWrap);

const noResults = document.createElement('p');
noResults.className = 'no-results';
noResults.hidden = true;
$('grid').after(noResults);

function applyFilter() {
  const q = searchTerm.trim().toLowerCase();
  let shown = 0;
  items.forEach(item => {
    let visible;
    if (q) {
      const text = (item.querySelector('h3').textContent + ' ' + item.querySelector('p').textContent).toLowerCase();
      visible = text.includes(q);
    } else {
      visible = item.dataset.cat === currentCat;
    }
    item.hidden = !visible;
    if (visible) shown++;
  });
  tabs.forEach(t => t.classList.toggle('active', !q && t.dataset.cat === currentCat));
  noResults.hidden = shown > 0;
  noResults.textContent = 'No results for \u201c' + searchTerm.trim() + '\u201d. Try another word.';
}

$('menuSearch').addEventListener('input', e => {
  searchTerm = e.target.value;
  applyFilter();
});
tabs.forEach(t => t.addEventListener('click', () => {
  searchTerm = '';
  $('menuSearch').value = '';
  currentCat = t.dataset.cat;
  applyFilter();
}));
applyFilter();

const DRINK_CATS = ['milk', 'fruit', 'coffee', 'frappe'];

const SAUCES = ['Sweet Chili', 'Garlic Mayo', 'BBQ'];
const FLAVORS = ['Octopus', 'Crab stick', 'Cheese', 'Shrimp'];
const free = list => list.map(x => [x, 0]);
const SNACKS = [
  { key: 'crispy chicken', label: '₱30 – ₱50', addons: [],
    groups: [
      { name: 'Pieces', field: 'size', choices: [['6 pcs', 30], ['8 pcs', 40], ['10 pcs', 50]] },
      { name: 'Sauce (free, pick 1)', field: 'detail', prefix: 'Sauce: ', choices: free(SAUCES) }
    ] },
  { key: 'nachos', label: '₱40 – ₱80', addons: [['Extra salsa', 10]],
    groups: [{ name: 'Size', field: 'size', choices: [['Small', 40], ['Medium', 60], ['Large', 80]] }] },
  { key: 'takoyaki', rename: 'Takoyaki', label: '₱95', addons: [],
    groups: [
      { name: 'Pieces', field: 'size', choices: [['10 pcs', 95]] },
      { name: 'Flavor (pick 1)', field: 'detail', prefix: 'Flavor: ', choices: free(FLAVORS) }
    ] },
  { key: 'mochi donut', label: '₱20 – ₱40', addons: [],
    groups: [{ name: 'Size', field: 'size', choices: [['Small', 20], ['Medium', 30], ['Large', 40]] }] }
];
function snackFor(name) {
  const n = name.trim().toLowerCase();
  return SNACKS.find(s => n.startsWith(s.key));
}

const snackDialog = document.createElement('dialog');
snackDialog.id = 'snackDialog';
document.body.appendChild(snackDialog);
let snackItem = null, snackCfg = null;

function snackTotal() {
  let t = 0;
  snackDialog.querySelectorAll('.selected').forEach(b => { t += Number(b.dataset.price) || 0; });
  return t;
}
function snackTitle() {
  $('snTitle').textContent = snackItem.querySelector('h3').textContent + ' · ₱' + snackTotal();
}
function openSnack(cfg, item) {
  snackCfg = cfg; snackItem = item;
  const btn = (c, selected, text) =>
    '<button type="button" class="choice' + (selected ? ' selected' : '') + '" data-value="' + c[0] +
    '" data-price="' + c[1] + '">' + text + '</button>';
  snackDialog.innerHTML =
    '<h3 id="snTitle"></h3>' +
    cfg.groups.map((g, gi) =>
      '<p class="label">' + g.name + '</p><div class="choices" data-gi="' + gi + '">' +
      g.choices.map((c, i) => btn(c, i === 0, c[0] + (g.field === 'size' ? ' · ₱' + c[1] : ''))).join('') +
      '</div>').join('') +
    (cfg.addons.length
      ? '<p class="label">Add-ons</p><div class="choices" data-adds="1">' +
        cfg.addons.map(c => btn(c, false, c[0] + ' +₱' + c[1])).join('') + '</div>'
      : '') +
    '<div class="actions"><button type="button" class="ghost" id="snCancel">Cancel</button>' +
    '<button type="button" class="solid" id="snOk">Add to order</button></div>';
  snackTitle();
  snackDialog.showModal();
}
snackDialog.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'snCancel') { snackDialog.close(); return; }
  if (b.id === 'snOk') { confirmSnack(); return; }
  if (!b.classList.contains('choice')) return;
  const group = b.closest('.choices');
  if (group.dataset.adds) b.classList.toggle('selected');
  else group.querySelectorAll('.choice').forEach(c => c.classList.toggle('selected', c === b));
  snackTitle();
});
function confirmSnack() {
  let size = '';
  const details = [];
  snackCfg.groups.forEach((g, gi) => {
    const sel = snackDialog.querySelector('.choices[data-gi="' + gi + '"] .selected');
    if (!sel) return;
    if (g.field === 'size') size = sel.dataset.value;
    else details.push((g.prefix || '') + sel.dataset.value);
  });
  snackDialog.querySelectorAll('[data-adds] .selected').forEach(b => details.push(b.dataset.value));
  const name = snackItem.querySelector('h3').textContent;
  addToCart({ name, size, price: snackTotal(), details: details.join(' - '), cat: snackItem.dataset.cat });
  snackDialog.close();
  showToast(name + ' added');
}
// ---------- end SNACKS ----------

function sizePrices(cat, base) {
  const key = Object.keys(SIZE_PRICES).find(k => k.toLowerCase() === String(cat).toLowerCase());
  return (key && SIZE_PRICES[key]) || { '24oz': base, '28oz': base + SIZE_UPCHARGE };
}
items.forEach(item => {
  const label = item.querySelector('.row b');
  const btn = item.querySelector('.add');
  const firstNumber = label.textContent.match(/\d+/);   // only the first number, so "₱85 / ₱99" gives 85
  const base = firstNumber ? Number(firstNumber[0]) : Number(btn.dataset.price);
  item.dataset.base = base;
  if (DRINK_CATS.includes(item.dataset.cat)) {
    const sizes = sizePrices(item.dataset.cat, base);
    label.textContent = '₱' + sizes['24oz'] + ' / ₱' + sizes['28oz'];
    label.title = '24oz / 28oz';
  }
  const snack = snackFor(item.querySelector('h3').textContent);
  if (snack) {
    if (snack.rename) item.querySelector('h3').textContent = snack.rename;
    label.textContent = snack.label;
  }

  if (!DRINK_CATS.includes(item.dataset.cat) && !snack) {
    const pick = document.createElement('span');
    pick.className = 'pick';
    pick.innerHTML = '<button type="button" aria-label="Less">\u2212</button><span>1</span><button type="button" aria-label="More">+</button>';
    const [minus, num, plus] = pick.children;
    item.dataset.qty = 1;
    const setQty = n => { n = Math.max(1, Math.min(20, n)); item.dataset.qty = n; num.textContent = n; };
    minus.addEventListener('click', () => setQty(Number(item.dataset.qty) - 1));
    plus.addEventListener('click', () => setQty(Number(item.dataset.qty) + 1));
    btn.before(pick);
  }
});
const pickStyle = document.createElement('style');
pickStyle.textContent = '.pick{display:inline-flex;align-items:center;gap:.3rem;margin-left:auto;margin-right:.5rem}' +
  '.pick button{width:26px;height:26px;padding:0;border-radius:50%;border:2px solid var(--brown,#3a2218);background:#fff;color:var(--brown,#3a2218);font:inherit;font-weight:700;line-height:1;cursor:pointer}' +
  '.pick button:hover{background:var(--taro,#d9c8f0)}' +
  '.pick span{min-width:1.2rem;text-align:center;font-weight:700}';
document.head.appendChild(pickStyle);

const menuNote = document.querySelector('.note');
if (menuNote) {
  menuNote.textContent = 'Every drink: sweetness 0 / 30 / 50 / 70 / 100% and ice levels. Sizes: 24oz or 28oz. ' +
    'Milk tea add-ons: ' + ADDONS.map(addonLabel).join(', ') + '. ' +
    'Fruit tea: Tea-based or Water-based, add-ons: ' + FRUIT_ADDONS.map(addonLabel).join(', ') + '. ' +
    'Coffee add-ons: ' + COFFEE_ADDONS.map(addonLabel).join(', ') + '. ' +
    'Frappe (blended, no ice option) add-ons: ' + FRAPPE_ADDONS.map(addonLabel).join(', ') + '.';
}

const toast = $('toast');
let toastTimer;
function showToast(msg, ms = 1800) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
}

let cart = [];
let pending = null;
let lastOrderMessage = '';

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}
function fallbackCopy(text) {
  const box = document.createElement('textarea');
  box.value = text;
  box.style.position = 'fixed';
  box.style.opacity = '0';
  document.body.appendChild(box);
  box.select();
  try { document.execCommand('copy'); } catch (err) { /* ignore */ }
  box.remove();
}

function cartCount() { return cart.reduce((sum, i) => sum + i.qty, 0); }
function cartTotal() { return cart.reduce((sum, i) => sum + i.price * i.qty, 0); }

function updateHeader() {
  $('cartCount').textContent = cartCount();
  $('cartTotal').textContent = cartTotal();
}

function addToCart(item) {
  const found = cart.find(i => i.name === item.name && i.size === item.size && i.details === item.details);
  if (found) found.qty += 1;
  else cart.push({ name: item.name, size: item.size, price: item.price, details: item.details, cat: item.cat, qty: 1 });
  updateHeader();
}

function lineText(i) {
  return i.name + (i.size ? ' (' + i.size + ')' : '') + (i.details ? ' - ' + i.details : '');
}

function todayKey() { return new Date().toLocaleDateString('en-CA'); }
function nextOrderNumber() {
  try {
    const saved = JSON.parse(localStorage.getItem('pc_orders') || '{}');
    return (saved.date === todayKey() ? saved.n : 0) + 1;
  } catch (err) { return 1; }
}
function saveOrderNumber(n) {
  try { localStorage.setItem('pc_orders', JSON.stringify({ date: todayKey(), n: n })); } catch (err) { /* ignore */ }
}

document.querySelectorAll('.choices').forEach(group => {
  if (group.id === 'addonChoices') return;   // add-ons can be ticked many at once
  group.addEventListener('click', e => {
    const btn = e.target.closest('.choice');
    if (!btn) return;
    group.querySelectorAll('.choice').forEach(c => c.classList.toggle('selected', c === btn));
  });
});

function renderAddons(cat) {
  const box = $('addonChoices');
  box.innerHTML = '';
  addonsFor(cat).forEach(a => {
    const b = document.createElement('button');
    b.className = 'choice';
    b.dataset.name = a.name;
    b.dataset.price = a.price;
    b.dataset.prefix = a.prefix || '';
    b.textContent = addonLabel(a);
    box.appendChild(b);
  });
}

function selectedAddons() {
  return [...$('addonChoices').querySelectorAll('.selected')].map(b => ({
    name: b.dataset.name, price: Number(b.dataset.price), prefix: b.dataset.prefix
  }));
}
function optTotal() {
  const addonsTotal = selectedAddons().reduce((sum, a) => sum + a.price, 0);
  return pending.prices[getChoice('sizeChoices')] + addonsTotal;
}
function refreshOptTitle() {
  $('optName').textContent = pending.name + ' · ₱' + optTotal();
}
$('sizeChoices').addEventListener('click', refreshOptTitle);
$('addonChoices').addEventListener('click', e => {
  const btn = e.target.closest('.choice');
  if (!btn) return;
  btn.classList.toggle('selected');
  refreshOptTitle();
});

function setChoice(groupId, value) {
  $(groupId).querySelectorAll('.choice').forEach(c => {
    c.classList.toggle('selected', c.dataset.value === value);
  });
}
function getChoice(groupId) {
  return $(groupId).querySelector('.selected').dataset.value;
}

document.querySelectorAll('.add').forEach(btn => {
  btn.addEventListener('click', () => {
    const item = btn.closest('.item');
    const name = item.querySelector('h3').textContent;
    const price = Number(item.dataset.base);
    const isDrink = DRINK_CATS.includes(item.dataset.cat);

    const snack = snackFor(name);          // snacks: pop-up na may options
    if (snack) { openSnack(snack, item); return; }

    if (!isDrink) {               // take-home: add ayon sa napiling dami
      const n = Number(item.dataset.qty) || 1;
      for (let k = 0; k < n; k++) addToCart({ name, size: '', price, details: '', cat: item.dataset.cat });
      showToast((n > 1 ? n + 'x ' : '') + name + ' added');
      item.dataset.qty = 1;
      const shown = item.querySelector('.pick span');
      if (shown) shown.textContent = 1;
      return;
    }

    pending = { name, cat: item.dataset.cat, prices: sizePrices(item.dataset.cat, price) };    // drinks: ask for sugar and ice first
    $('optDialog').dataset.cat = item.dataset.cat;   // colors the popup for this tab
    setChoice('sizeChoices', '24oz');
    $('baseGroup').hidden = item.dataset.cat !== 'fruit';
    setChoice('baseChoices', 'Tea-based');
    renderAddons(item.dataset.cat);
    refreshOptTitle();
    setChoice('sugarChoices', '100%');
    setChoice('iceChoices', 'Regular Ice');
    const blended = item.dataset.cat === 'frappe';      // frappe ay blended, walang ice option
    $('iceLabel').hidden = blended;
    $('iceChoices').hidden = blended;
    $('optDialog').showModal();
  });
});

$('optCancel').addEventListener('click', () => $('optDialog').close());

$('optConfirm').addEventListener('click', () => {
  const size = getChoice('sizeChoices');
  const sugar = getChoice('sugarChoices');
  const ice = pending.cat === 'frappe' ? '' : getChoice('iceChoices');
  const addons = selectedAddons();
  const price = optTotal();
  const base = pending.cat === 'fruit' ? getChoice('baseChoices') + ' - ' : '';
  const details = base + sugar + ' Sugar' + (ice ? ' - ' + ice : '') +
    (addons.length ? ' - ' + addons.map(a => (a.prefix || 'Extra') + ' ' + a.name).join(', ') : '');
  addToCart({ name: pending.name, size, price, details, cat: pending.cat });
  $('optDialog').close();
  showToast(pending.name + ' added');
});

function renderOrder() {
  const list = $('orderList');
  list.innerHTML = '';
  cart.forEach((item, index) => {
    const li = document.createElement('li');

    const info = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = item.name + (item.size ? ' (' + item.size + ')' : '');
    info.appendChild(strong);
    if (item.details) {
      const small = document.createElement('small');
      small.textContent = item.details;
      info.appendChild(small);
    }
    const qtyRow = document.createElement('div');
    qtyRow.className = 'qty';
    qtyRow.innerHTML =
      '<button class="qty-btn" data-action="minus" data-index="' + index + '" aria-label="Less">−</button>' +
      '<span>' + item.qty + '</span>' +
      '<button class="qty-btn" data-action="plus" data-index="' + index + '" aria-label="More">+</button>';
    info.appendChild(qtyRow);

    const right = document.createElement('div');
    right.className = 'line-right';
    right.innerHTML = '<span class="line-price">₱' + (item.price * item.qty) + '</span>';
    const rm = document.createElement('button');
    rm.className = 'remove';
    rm.textContent = 'Remove';
    rm.dataset.index = index;
    right.appendChild(rm);

    li.append(info, right);
    li.dataset.cat = item.cat || '';
    list.appendChild(li);
  });
  $('orderTotal').textContent = cartTotal();
}

$('orderList').addEventListener('click', e => {
  const qtyBtn = e.target.closest('.qty-btn');
  const rm = e.target.closest('.remove');
  if (!qtyBtn && !rm) return;

  if (qtyBtn) {
    const item = cart[Number(qtyBtn.dataset.index)];
    if (qtyBtn.dataset.action === 'plus') {
      if (item.qty < 20) item.qty += 1;
    } else {
      item.qty -= 1;
      if (item.qty <= 0) cart.splice(Number(qtyBtn.dataset.index), 1);
    }
  } else {
    cart.splice(Number(rm.dataset.index), 1);
  }

  updateHeader();
  if (cart.length === 0) { $('orderDialog').close(); showToast('Your order is empty.'); return; }
  renderOrder();
});

// ---------- Payment: Pay at the store or GCash ----------
let payMethod = 'store';
function setPay(method) {
  payMethod = method;
  $('payChoices').querySelectorAll('.choice').forEach(b => b.classList.toggle('selected', b.dataset.pay === method));
  $('gcashPane').hidden = method !== 'gcash';
  if (method === 'gcash') {
    $('gcashNum').textContent = GCASH_NUMBER;
    $('gcashName').textContent = GCASH_NAME;
    $('gcashInfo').textContent = 'Send ₱' + cartTotal() + ' to the GCash number above. ' +
      'Then type the reference number from your receipt and press Place order.';
  }
  $('payHint').textContent = method === 'gcash'
    ? 'The shop will confirm your GCash payment when you pick up.'
    : 'Pay at the store when you pick up.';
  $('orderError').textContent = '';
}
$('payChoices').addEventListener('click', e => {
  const b = e.target.closest('.choice');
  if (b) setPay(b.dataset.pay);
});
$('gcashCopy').addEventListener('click', () => {
  copyText(GCASH_NUMBER);
  $('gcashCopy').textContent = 'Copied!';
  setTimeout(() => { $('gcashCopy').textContent = 'Copy number'; }, 1500);
});
// walang GCash number = walang GCash option
if (!GCASH_NUMBER) $('payChoices').querySelector('[data-pay="gcash"]').hidden = true;

$('cartBtn').addEventListener('click', () => {
  if (cart.length === 0) { showToast('Your order is empty. Add a drink from the menu.', 2500); return; }
  renderOrder();
  $('previewNo').textContent = 'Order #' + nextOrderNumber();
  $('gcashRef').value = '';
  setPay('store');
  $('orderError').textContent = '';
  $('orderView').hidden = false;
  $('doneView').hidden = true;
  $('orderDialog').showModal();
});

$('orderClose').addEventListener('click', () => $('orderDialog').close());
$('msgLink').addEventListener('click', () => copyText(lastOrderMessage));
$('copyOrder').addEventListener('click', () => {
  copyText(lastOrderMessage);
  const b = $('copyOrder');
  b.textContent = 'Copied!';
  setTimeout(() => { b.textContent = 'Copy order'; }, 1500);
});
$('doneClose').addEventListener('click', () => $('orderDialog').close());

$('placeOrder').addEventListener('click', () => {
  const name = $('custName').value.trim();
  const phone = $('custPhone').value.replace(/[\s-]/g, '');

  if (!name) { $('orderError').textContent = 'Please enter your name.'; return; }
  if (!/^(09|\+639)\d{9}$/.test(phone)) {
    $('orderError').textContent = 'Please enter a valid mobile number (example: 09123456789).';
    return;
  }

  const gcash = payMethod === 'gcash';
  const gcashRef = $('gcashRef').value.replace(/\s/g, '');
  if (gcash && gcashRef.length < 6) {
    $('orderError').textContent = 'Please pay with GCash, then enter the reference number from your receipt.';
    return;
  }

  const number = nextOrderNumber();
  saveOrderNumber(number);
  const ticketTitle = 'Order #' + number + ' \u2014 Ready in ' + $('pickup').value;
  const pickupText = $('pickup').selectedOptions[0].text.toLowerCase();
  const total = cartTotal();
  const lines = cart.map(i => i.qty + 'x ' + lineText(i) + ' (₱' + (i.price * i.qty) + ')');
  const message = ticketTitle + '\nName: ' + name + '\nPhone: ' + phone + '\n' +
    lines.map(l => '- ' + l).join('\n') + '\nTotal: ₱' + total +
    (gcash ? ' (paid via GCash, ref ' + gcashRef + ')' : ' (pay at the store)');

  $('thanksMsg').textContent = 'Thank you, ' + name + '! Your order is ready ' + pickupText + '. See you at Pearl & Co. 🧋';
  $('orderNo').textContent = ticketTitle;
  const ticketList = $('ticketList');
  ticketList.innerHTML = '';
  lines.forEach(l => {
    const li = document.createElement('li');
    li.textContent = l;
    ticketList.appendChild(li);
  });
  $('ticketTotal').textContent = 'Name: ' + name + ' \u00b7 Total: ₱' + total;
  $('doneInfo').textContent = gcash
    ? 'Paid with GCash (ref ' + gcashRef + '). Show this to the cashier when you pick up. The shop will confirm your payment.'
    : 'Show this to the cashier and pay at the store when you pick up.';
  lastOrderMessage = message;
  $('msgLink').href = 'https://m.me/' + MESSENGER_PAGE + '?text=' + encodeURIComponent(message);

  if (window.onOrderPlaced) window.onOrderPlaced({ number, name, phone, pickup: $('pickup').value, lines, total,
    payment: gcash ? 'GCash' : 'Store', gcashRef: gcash ? gcashRef : '' });

  cart = [];
  updateHeader();
  $('orderView').hidden = true;
  $('doneView').hidden = false;
});

(function mobileMenu() {
  const style = document.createElement('style');
  style.textContent = `
.menu-btn{display:none;background:transparent;border:2px solid var(--brown,#3a2218);color:var(--brown,#3a2218);border-radius:10px;width:44px;height:40px;font-size:1.4rem;line-height:1;cursor:pointer}
@media (max-width:760px){
  .top{gap:.6rem}
  .logo{font-size:1.3rem}
  .cart{padding:.5rem .8rem;font-size:.85rem}
  .menu-btn{display:block;margin-left:auto}
  .top nav.open{display:flex;flex-direction:column;gap:0;position:absolute;top:100%;left:0;right:0;background:var(--taro,#d9c8f0);padding:.5rem 5vw 1rem;box-shadow:0 12px 20px rgba(58,34,24,.2)}
  .top nav.open a{padding:.8rem 0;font-size:1.2rem;border-bottom:1px solid rgba(58,34,24,.15)}
}`;
  document.head.appendChild(style);

  const nav = document.querySelector('.top nav');
  const btn = document.createElement('button');
  btn.className = 'menu-btn';
  btn.type = 'button';
  btn.textContent = '☰';
  btn.setAttribute('aria-label', 'Open menu');
  btn.setAttribute('aria-expanded', 'false');
  $('cartBtn').before(btn);

  function setOpen(open) {
    nav.classList.toggle('open', open);
    btn.textContent = open ? '✕' : '☰';
    btn.setAttribute('aria-expanded', String(open));
  }
  btn.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setOpen(false)));
})();

(function qtyStyles() {
  const style = document.createElement('style');
  style.textContent = `
dialog{max-height:90vh;overflow:auto}
.qty{display:flex;align-items:center;gap:.6rem;margin-top:.4rem}
.qty-btn{width:30px;height:30px;border-radius:50%;border:2px solid var(--brown,#3a2218);background:#fff;color:var(--brown,#3a2218);font:inherit;font-weight:700;font-size:1.1rem;line-height:1;cursor:pointer}
.qty-btn:hover{background:var(--taro,#d9c8f0)}
.qty span{min-width:1.4rem;text-align:center;font-weight:700}
.line-right{display:flex;flex-direction:column;align-items:flex-end;gap:.3rem}
.line-price{font-weight:700}
.thanks{font-size:1.15rem;font-weight:500;margin-bottom:.8rem}
.preview-no{font-family:'Baloo 2',sans-serif;font-size:1.5rem;font-weight:800;color:var(--caramel,#b9772f);margin:-.4rem 0 .8rem}
.ticket{border:2px dashed var(--brown,#3a2218);border-radius:var(--radius,18px);padding:1rem;margin-bottom:.8rem}
.ticket .order-no{font-size:1.5rem;margin:0 0 .7rem;padding:.4rem}
.ticket-list{list-style:none;display:grid;gap:.4rem;margin:0 0 .7rem;padding:0;font-size:.95rem}
.ticket-total{font-weight:700}`;
  document.head.appendChild(style);
})();

(function searchStyles() {
  const style = document.createElement('style');
  style.textContent = `
.search{margin-bottom:1rem}
.search input{width:100%;max-width:420px;padding:.7rem 1.1rem .7rem 2.7rem;border:2px solid var(--taro,#d9c8f0);border-radius:999px;font:inherit;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='%233a2218' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='M20 20l-3.5-3.5'/%3E%3C/svg%3E") no-repeat 16px center;color:var(--ink,#2a1a14)}
.search input:focus{outline:none;border-color:var(--brown,#3a2218)}
.no-results{margin:1rem 0;font-weight:500}
.no-results[hidden]{display:none}`;
  document.head.appendChild(style);
})();