
(function () {
 
  const STATUSES = ['New', 'Preparing', 'Ready', 'Picked up', 'Cancelled'];
  const NEXT = { 'New': 'Preparing', 'Preparing': 'Ready', 'Ready': 'Picked up' };
  const NEXT_LABEL = { 'New': 'Start preparing', 'Preparing': 'Mark ready', 'Ready': 'Picked up' };
  const REFRESH_MS = 2000;     
  const SOLDOUT_MS = 30000;    
  const ONLINE = true;
  window.ORDERS_ONLINE = ONLINE;

  const el = id => document.getElementById(id);
  function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  // <pure>  (plain helper functions, no page needed)
  function lineQty(line) { const m = String(line).match(/^(\d+)x\s/); return m ? Number(m[1]) : 1; }
  function lineName(line) { return String(line).replace(/^\d+x\s+/, '').split(' (')[0].trim(); }
  function dayKeysBack(n, from) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(from.getTime());
      d.setDate(d.getDate() - i);
      out.push(d.toLocaleDateString('en-CA'));
    }
    return out;
  }
  function computeSales(orders, today, keys) {
    const valid = orders.filter(o => o.status !== 'Cancelled');
    const sum = list => list.reduce((s, o) => s + Number(o.total), 0);
    const todays = valid.filter(o => o.date === today);
    const week = valid.filter(o => keys.indexOf(o.date) !== -1);
    const perDay = keys.map(k => {
      const l = valid.filter(o => o.date === k);
      return { day: k, orders: l.length, sales: sum(l) };
    });
    const best = {};
    valid.forEach(o => o.lines.forEach(l => { const n = lineName(l); best[n] = (best[n] || 0) + lineQty(l); }));
    const top = Object.keys(best).map(n => ({ name: n, qty: best[n] })).sort((a, b) => b.qty - a.qty).slice(0, 5);
    return {
      todayOrders: todays.length, todaySales: sum(todays),
      weekOrders: week.length, weekSales: sum(week),
      allOrders: valid.length, allSales: sum(valid),
      avg: valid.length ? Math.round(sum(valid) / valid.length) : 0,
      perDay: perDay, top: top
    };
  }
  function csvCell(v) {
    let s = String(v === null || v === undefined ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;   // stops spreadsheet formulas
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function buildCsv(orders) {
    const head = ['Order #', 'Date', 'Time', 'Name', 'Phone', 'Ready in', 'Items', 'Total', 'Status'];
    const rows = orders.map(o => [
      o.number, o.date, new Date(o.time).toLocaleTimeString(), o.name, o.phone, o.pickup,
      o.lines.join(' | '), o.total, o.status
    ].map(csvCell).join(','));
    return [head.join(',')].concat(rows).join('\r\n');
  }
  // </pure>

  // ----- saving things in the browser -----
  function load(store, key, fallback) {
    try {
      const v = JSON.parse(store.getItem(key));
      return v === null || v === undefined ? fallback : v;
    } catch (err) { return fallback; }
  }
  function save(store, key, value) {
    try { store.setItem(key, JSON.stringify(value)); } catch (err) { /* ignore */ }
  }
  const todayKey = () => new Date().toLocaleDateString('en-CA');
  function rememberOrder(id) {   // para makita ng customer ang order niya kahit hindi naka-login
    const ids = load(localStorage, 'pc_my_ids', []).filter(x => x !== id);
    ids.unshift(id);
    save(localStorage, 'pc_my_ids', ids.slice(0, 10));
  }

  let session = load(sessionStorage, 'pc_session', null);  
  let loginRole = 'customer';
  let gateMode = false;   
  
  const firebaseConfig = {
    apiKey: "AIzaSyD0TcpsNr60bli1cEhE9-FPWqp44SB8diU",
    authDomain: "pearlandco-abc85.firebaseapp.com",
    projectId: "pearlandco-abc85",
    appId: "1:644862804876:web:77ef83eecb60d6955c8ca9"
  };
  const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  let fb = null;
  const ready = (async () => {
    const [A, U, S] = await Promise.all([
      import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')
    ]);
    const app = A.initializeApp(firebaseConfig);
    const auth = U.getAuth(app);
    await auth.authStateReady();  
    fb = { A, U, S, app, auth, db: S.getFirestore(app) };
    return fb;
  })();

 
  let cache = [], unsub = null, firstSnap = null;
  async function startWatch() {
    const f = await ready;
    if (unsub) return firstSnap;
    const S = f.S;
    firstSnap = new Promise((resolve, reject) => {
      unsub = S.onSnapshot(
        S.query(S.collection(f.db, 'orders'), S.orderBy('createdAt', 'desc'), S.limit(300)),
        snap => {
          cache = snap.docs.map(d => { const x = d.data(); delete x.createdAt; x.id = d.id; return x; });
          resolve();
        },
        err => { console.error('Orders listener error:', err); unsub = null; reject(err); }
      );
    });
    return firstSnap;
  }
  function stopWatch() { if (unsub) { unsub(); unsub = null; } cache = []; }

  async function roleOf(f, uid) {
    try {
      const r = await f.S.getDoc(f.S.doc(f.db, 'users', uid));
      const role = r.exists() ? r.data().role : '';
      return role === 'owner' || role === 'staff' ? role : '';
    } catch (err) { return ''; }
  }

  const store = {
    async login(email, pass) {
      const f = await ready;
      let cred;
      try {
        cred = await f.U.signInWithEmailAndPassword(f.auth, email, pass);
      } catch (e) {
        if (e && (e.code === 'auth/network-request-failed' || e.code === 'auth/operation-not-supported-in-this-environment')) throw e;
        return null;   
      }
      const role = await roleOf(f, cred.user.uid);
      if (!role) { await f.U.signOut(f.auth); return null; }
      return role;
    },
    async logout() { stopWatch(); const f = await ready; await f.U.signOut(f.auth); },
    stop: stopWatch,

   
    async addOrder(order, ownNumber) {
      try {
        const f = await ready, S = f.S, day = todayKey();
        let number = order.number;
        if (!ownNumber) {
          const cref = S.doc(f.db, 'counters', day);
          number = await S.runTransaction(f.db, async tx => {
            const s = await tx.get(cref);
            const n = (s.exists() ? s.data().n : 0) + 1;
            tx.set(cref, { n: n });
            return n;
          });
        }
        const ref = await S.addDoc(S.collection(f.db, 'orders'), {
          number: number, name: order.name, phone: order.phone, pickup: order.pickup,
          lines: order.lines, total: order.total, status: 'New',
          uid: f.auth.currentUser ? f.auth.currentUser.uid : null,
          date: day, time: new Date().toISOString(), createdAt: S.serverTimestamp()
        });
        rememberOrder(ref.id);
        return { number: number, id: ref.id };
      } catch (err) {
        console.error('Order failed:', err);
        return { failed: true };
      }
    },
    async customerSignIn(email, pass) {
      const f = await ready;
      const cred = await f.U.signInWithEmailAndPassword(f.auth, email, pass);
      return { uid: cred.user.uid, name: cred.user.displayName || email.split('@')[0] };
    },
    async customerSignUp(name, email, pass) {
      const f = await ready;
      const cred = await f.U.createUserWithEmailAndPassword(f.auth, email, pass);
      if (name) await f.U.updateProfile(cred.user, { displayName: name });
      return { uid: cred.user.uid, name: name || email.split('@')[0] };
    },
   
    async watchMine(cb) {
      const f = await ready, S = f.S, found = new Map(), offs = [];
      const emit = () => cb([...found.values()].sort((a, b) => String(b.time).localeCompare(String(a.time))));
      const take = d => { if (d.exists()) { const x = d.data(); delete x.createdAt; x.id = d.id; found.set(d.id, x); } };
      const u = f.auth.currentUser;
      if (u) offs.push(S.onSnapshot(
        S.query(S.collection(f.db, 'orders'), S.where('uid', '==', u.uid), S.limit(30)),
        snap => { snap.docs.forEach(take); emit(); }, e => console.error('My orders:', e)));
      load(localStorage, 'pc_my_ids', []).forEach(id => offs.push(S.onSnapshot(
        S.doc(f.db, 'orders', id), d => { take(d); emit(); }, e => console.error('My order:', e))));
      emit();
      return () => offs.forEach(o => o());
    },
    async listOrders() { await startWatch(); return cache.slice(); },
    async setStatus(id, status) {
      const f = await ready;
      await f.S.updateDoc(f.S.doc(f.db, 'orders', id), { status: status });
    },
    async getSoldOut() {
      const f = await ready;
      const s = await f.S.getDoc(f.S.doc(f.db, 'config', 'soldout'));
      return s.exists() ? (s.data().items || []) : [];
    },
    async setSoldOut(name, flag) {
      const f = await ready, S = f.S;
      await S.setDoc(S.doc(f.db, 'config', 'soldout'),
        { items: flag ? S.arrayUnion(name) : S.arrayRemove(name) }, { merge: true });
    },
    async listStaff() {
      const f = await ready, S = f.S;
      const snap = await S.getDocs(S.query(S.collection(f.db, 'users'), S.where('role', '==', 'staff')));
      return snap.docs.map(d => d.data().email || d.id);
    },
    async addStaff(email, pass) {
      if (!/^\S+@\S+\.\S+$/.test(email) || pass.length < 6) {
        return { ok: false, error: 'Use a real email and a password of 6+ characters.' };
      }
      const f = await ready;
      try {

        const app2 = f.A.initializeApp(firebaseConfig, 'staff-' + Date.now());
        const auth2 = f.U.getAuth(app2);
        const cred = await f.U.createUserWithEmailAndPassword(auth2, email, pass);
        await f.S.setDoc(f.S.doc(f.db, 'users', cred.user.uid), { role: 'staff', email: email });
        await f.U.signOut(auth2);
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e && e.code === 'auth/email-already-in-use' ? 'That email already has an account.' : 'Could not create the account.' };
      }
    },
    async removeStaff(email) {
      const f = await ready, S = f.S;
      const snap = await S.getDocs(S.query(S.collection(f.db, 'users'), S.where('email', '==', email)));
      for (const d of snap.docs) { if (d.data().role === 'staff') await S.deleteDoc(d.ref); }
    }
  };

  
  const style = document.createElement('style');
  style.textContent = `
.login-btn{background:transparent;color:var(--brown,#3a2218);border:2px solid var(--brown,#3a2218);border-radius:999px;padding:.45rem 1rem;font:inherit;font-weight:500;cursor:pointer;white-space:nowrap}
.login-btn:hover{background:rgba(58,34,24,.08)}
.small{padding:.35rem .9rem!important;font-size:.9rem}

/* sold-out items on the customer menu */
.item.soldout{position:relative;opacity:.6;filter:grayscale(.5)}
.item.soldout::after{content:"Sold out";position:absolute;top:12px;right:12px;background:#b3261e;color:#fff;padding:.15rem .6rem;border-radius:999px;font-size:.8rem;font-weight:700}
.add:disabled{background:#8a8a8a!important;cursor:not-allowed;transform:none!important}

/* the full-screen dashboard */
#dashDialog{padding:0;margin:0;border-radius:0;max-width:100vw;max-height:100vh;max-height:100dvh;width:100%;height:100%;background:#f6efff;overflow:hidden}
#dashDialog[open]{display:flex;flex-direction:column;animation:none}
.adm-top{display:flex;align-items:center;gap:.8rem 1.2rem;flex-wrap:wrap;padding:.7rem 1.2rem;background:var(--brown,#3a2218);color:var(--milk,#fbf8ff)}
.adm-brand{font-family:'Baloo 2',sans-serif;font-size:1.5rem;font-weight:800;line-height:1.1}
.adm-role{display:inline-block;margin-left:.5rem;padding:.1rem .7rem;border-radius:999px;background:var(--taro,#d9c8f0);color:var(--brown,#3a2218);font-size:.85rem;font-family:'DM Sans',sans-serif;font-weight:700;vertical-align:middle}
.adm-live{flex:1 1 200px;font-size:.85rem;opacity:.9}
.adm-live::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:#5bd37a;margin-right:.5rem;animation:livePulse 1.6s infinite}
@keyframes livePulse{50%{opacity:.25}}
.adm-tools{display:flex;gap:.5rem;flex-wrap:wrap}
.adm-tools .ghost{color:var(--milk,#fbf8ff);border-color:rgba(255,255,255,.55)}
.adm-tools .solid{background:var(--taro,#d9c8f0);color:var(--brown,#3a2218);border-color:var(--taro,#d9c8f0)}
.adm-tabs{display:flex;gap:.4rem;overflow-x:auto;padding:.6rem 1.2rem 0;background:#fff;border-bottom:2px solid var(--taro,#d9c8f0)}
.adm-tab{flex:0 0 auto;border:0;border-bottom:4px solid transparent;background:transparent;color:var(--brown,#3a2218);font:inherit;font-weight:700;padding:.6rem 1rem;cursor:pointer}
.adm-tab.active{border-bottom-color:var(--caramel,#b9772f)}
.adm-tab:hover{background:#f6efff}
.badge-new{display:inline-block;margin-left:.4rem;min-width:1.4rem;text-align:center;padding:0 .4rem;border-radius:999px;background:#b3261e;color:#fff;font-size:.78rem}
.adm-alert{margin:.6rem 1.2rem 0;padding:.5rem .9rem;border-radius:10px;background:#fdecec;color:#b3261e;font-weight:500}
.adm-body{flex:1;min-height:0;overflow:auto;padding:1.2rem}
.board{display:grid;grid-template-columns:repeat(4,minmax(260px,1fr));gap:1rem;align-items:start}
.col{background:#fff;border-radius:16px;padding:.8rem;border-top:6px solid #bbb}
.col-new{border-top-color:#e2a700}.col-preparing{border-top-color:#5b9cf0}.col-ready{border-top-color:#4fa86a}.col-done{border-top-color:#999}
.col-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:.6rem;font-size:1.05rem}
.col-count{min-width:1.8rem;text-align:center;padding:.05rem .5rem;border-radius:999px;background:var(--taro,#d9c8f0);font-weight:700}
.col-empty{color:#8a7a74;font-size:.9rem}
.ocard{border:2px solid #eee;border-radius:12px;padding:.7rem .8rem;margin-bottom:.7rem;background:#fff}
.ocard.s-new{background:#fff8dc;border-color:#e2a700}
.ocard.s-preparing{background:#eaf3ff;border-color:#5b9cf0}
.ocard.s-ready{background:#eaf7ee;border-color:#4fa86a}
.ocard.s-picked-up{background:#f3f3f3;border-color:#ccc}
.ocard.s-cancelled{background:#fdecec;border-color:#e08a8a}
.ocard.fresh{animation:freshPulse 1s ease 4}
@keyframes freshPulse{50%{box-shadow:0 0 0 6px rgba(226,167,0,.45)}}
.ocard-top{display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap}
.ocard-top small,.ocard-meta{color:#5a4640;font-size:.85rem}
.ocard-lines{margin:.4rem 0 .6rem 1.1rem;padding:0;font-size:.92rem}
.ocard-foot{display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap}
.ocard-btns{display:flex;gap:.4rem;flex-wrap:wrap}
.hist-bar{display:flex;gap:1rem;align-items:center;flex-wrap:wrap;margin-bottom:.8rem}
.hist-bar input{flex:1 1 260px;max-width:420px;padding:.6rem .9rem;border:2px solid var(--taro,#d9c8f0);border-radius:999px;font:inherit}
.table-wrap{overflow:auto;background:#fff;border-radius:14px}
.hist{width:100%;border-collapse:collapse;font-size:.92rem}
.hist th,.hist td{text-align:left;padding:.6rem .8rem;border-bottom:1px solid #eee;vertical-align:top}
.hist th{background:var(--taro,#d9c8f0);position:sticky;top:0}
.pill{display:inline-block;padding:.1rem .6rem;border-radius:999px;font-size:.8rem;font-weight:700;background:#eee}
.pill.s-new{background:#ffe9a8}.pill.s-preparing{background:#cfe3ff}.pill.s-ready{background:#cdeed7}.pill.s-cancelled{background:#f7c9c9}
.menu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:.8rem}
.mcard{display:flex;flex-direction:column;gap:.3rem;background:#fff;border:2px solid var(--taro,#d9c8f0);border-radius:14px;padding:.8rem 1rem}
.mcard.out{background:#fdecec;border-color:#e08a8a}
.mcard small{color:#5a4640}
.mcard button{align-self:flex-start;margin-top:.4rem}
.stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:.8rem;margin-bottom:1.2rem}
.stat{background:#fff;border-radius:14px;padding:.9rem 1rem;border-left:6px solid var(--caramel,#b9772f)}
.stat b{display:block;font-size:1.6rem;font-family:'Baloo 2',sans-serif}
.stat span{color:#5a4640;font-size:.88rem}
.pane-title{font-family:'Baloo 2',sans-serif;font-size:1.3rem;margin:1.2rem 0 .6rem;color:var(--brown,#3a2218)}
.bar-row{display:grid;grid-template-columns:90px 1fr 110px;gap:.6rem;align-items:center;font-size:.9rem;margin-bottom:.4rem}
.bar-track{background:#fff;border-radius:8px;height:16px;overflow:hidden}
.bar{height:100%;background:linear-gradient(90deg,#a65f1a,#d98a3d);border-radius:8px}
.best{margin:0 0 1rem 1.3rem}
.best li{margin-bottom:.3rem}
#myDialog{width:min(94vw,520px)}
#myList{list-style:none;display:grid;gap:.8rem;padding:0;margin:0 0 1rem}
.my-card{border:2px solid var(--taro,#d9c8f0);border-radius:14px;padding:.8rem 1rem}
.my-card.s-ready{background:#eaf7ee;border-color:#4fa86a}
.my-card.s-cancelled{background:#fdecec;border-color:#e08a8a}
.my-top{display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap}
.steps{display:flex;gap:.3rem;flex-wrap:wrap;margin:.5rem 0}
.step{padding:.15rem .6rem;border-radius:999px;background:#eee;font-size:.8rem;color:#777}
.step.done{background:#cfe3ff;color:#234}
.step.now{background:var(--brown,#3a2218);color:var(--milk,#fbf8ff);font-weight:700}
.my-msg{font-weight:700;margin:.2rem 0 .4rem}
.staff-wrap{max-width:560px}
#staffList{list-style:none;display:grid;gap:.5rem;padding:0;margin:0 0 1rem}
.staff-row{display:flex;justify-content:space-between;align-items:center;gap:.6rem;background:#fff;border-radius:12px;padding:.6rem .9rem}
.row-inputs{display:flex;gap:.5rem;flex-wrap:wrap}
.row-inputs input{flex:1 1 140px;margin:0;padding:.6rem .8rem;border:2px solid var(--taro,#d9c8f0);border-radius:10px;font:inherit}
@media (max-width:760px){
  .login-btn{padding:.45rem .7rem;font-size:.85rem}
  .board{grid-template-columns:repeat(4,82vw);overflow-x:auto;padding-bottom:.5rem}
  .adm-top{padding:.6rem .8rem}
  .adm-body{padding:.8rem}
  .bar-row{grid-template-columns:70px 1fr 90px}
}`;
  document.head.appendChild(style);

  
  const wrap = document.createElement('div');
  wrap.innerHTML = `
<dialog id="loginDialog">
  <h3 id="loginTitle">Login</h3>
  <div class="choices" id="roleTabs">
    <button class="choice selected" data-role="customer">Customer</button>
    <button class="choice" data-role="staff">Staff</button>
    <button class="choice" data-role="owner">Owner</button>
  </div>
  <div id="loginCustomer">
    <div class="choices" id="custMode" style="margin-top:.8rem">
      <button class="choice selected" data-mode="guest">Guest</button>
      <button class="choice" data-mode="signin">Log in</button>
      <button class="choice" data-mode="signup">Sign up</button>
    </div>
    <p class="hint" id="custHint" style="margin:.8rem 0"></p>
    <label id="nameRow">Name <input id="loginName" type="text" autocomplete="name"></label>
  </div>
  <div id="loginStaff" hidden>
    <label style="margin-top:.8rem">Email <input id="loginUser" type="email" autocomplete="username"></label>
    <label>Password <input id="loginPass" type="password" autocomplete="current-password"></label>
  </div>
  <p class="error" id="loginError"></p>
  <div class="actions">
    <button class="ghost" id="loginCancel">Cancel</button>
    <button class="solid" id="loginGo">Continue</button>
  </div>
</dialog>

<dialog id="acctDialog">
  <h3>Your account</h3>
  <p id="acctInfo"></p>
  <div class="actions">
    <button class="ghost" id="acctClose">Close</button>
    <button class="solid" id="acctDash" hidden>Open dashboard</button>
    <button class="ghost" id="acctLogout">Log out</button>
  </div>
</dialog>

<dialog id="myDialog">
  <h3>My orders</h3>
  <p class="hint" id="myNote"></p>
  <ul id="myList"></ul>
  <div class="actions"><button class="solid" id="myClose">Close</button></div>
</dialog>

<dialog id="dashDialog">
  <div class="adm-top">
    <div class="adm-brand">Pearl &amp; Co. <span class="adm-role" id="admRole"></span></div>
    <div class="adm-live" id="dashUpdated"></div>
    <div class="adm-tools">
      <button class="ghost small" id="soundToggle">🔔 Sound on</button>
      <button class="ghost small" id="dashRefresh">Refresh</button>
      <button class="ghost small" id="fsToggle">⛶ Full screen</button>
      <button class="solid small" id="dashClose">Back to shop</button>
    </div>
  </div>
  <div class="adm-tabs" id="dashTabs">
    <button class="adm-tab active" data-tab="board">Orders<span class="badge-new" id="newBadge" hidden></span></button>
    <button class="adm-tab" data-tab="history">History</button>
    <button class="adm-tab" data-tab="menu">Menu</button>
    <button class="adm-tab" data-tab="sales" id="tabSales" hidden>Sales</button>
    <button class="adm-tab" data-tab="staff" id="tabStaff" hidden>Staff</button>
  </div>
  <div class="adm-alert" id="dashAlert" hidden></div>
  <div class="adm-body">
    <div id="paneBoard"><div class="board" id="board"></div></div>

    <div id="paneHistory" hidden>
      <div class="hist-bar">
        <input id="histSearch" type="search" placeholder="Search name, phone, order number or item" autocomplete="off">
        <span id="histCount"></span>
      </div>
      <div class="table-wrap">
        <table class="hist">
          <thead><tr><th>When</th><th>#</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th></tr></thead>
          <tbody id="histBody"></tbody>
        </table>
      </div>
    </div>

    <div id="paneMenu" hidden>
      <p class="hint" style="margin-bottom:.8rem">Tap a button to mark an item sold out. Customers see it right away and cannot add it to their order.</p>
      <div class="menu-grid" id="menuGrid"></div>
    </div>

    <div id="paneSales" hidden>
      <div class="stat-grid" id="statGrid"></div>
      <h4 class="pane-title">Last 7 days</h4>
      <div id="dayBars"></div>
      <h4 class="pane-title">Best sellers</h4>
      <ol class="best" id="bestList"></ol>
      <button class="ghost" id="exportCsv">Download all orders (CSV)</button>
    </div>

    <div id="paneStaff" hidden>
      <div class="staff-wrap">
        <p class="hint" id="staffNote" style="margin-bottom:.8rem"></p>
        <ul id="staffList"></ul>
        <div class="row-inputs">
          <input id="staffUser" type="email" placeholder="New staff email" autocomplete="off">
          <input id="staffPass" type="password" placeholder="Password (6+ characters)" autocomplete="new-password">
          <button class="solid" id="staffAdd">Add staff</button>
        </div>
        <p class="error" id="staffError"></p>
      </div>
    </div>
  </div>
</dialog>`;
  while (wrap.firstChild) document.body.appendChild(wrap.firstChild);

 
  const loginBtn = document.createElement('button');
  loginBtn.type = 'button';
  loginBtn.className = 'login-btn';
  el('cartBtn').before(loginBtn);

  function updateLoginBtn() {
    let label = 'Login';
    if (session) {
      if (session.role === 'owner') label = 'Owner';
      else if (session.role === 'staff') label = 'Staff: ' + session.name;
      else label = session.name ? 'Hi, ' + session.name.split(' ')[0] : 'Guest';
    }
    loginBtn.textContent = label;
  }

  function openDialog(id) { const d = el(id); if (!d.open) d.showModal(); }

  function setSession(s) {
    session = s;
    save(sessionStorage, 'pc_session', s);
    updateLoginBtn();
    if (s && s.role === 'customer' && s.name && el('custName')) el('custName').value = s.name;
  }

  
  let custMode = 'guest';  
  function applyMode() {
    const customer = loginRole === 'customer';
    el('custMode').querySelectorAll('.choice').forEach(b => b.classList.toggle('selected', b.dataset.mode === custMode));
    el('nameRow').hidden = !(customer && (custMode === 'guest' || custMode === 'signup'));
    el('loginStaff').hidden = customer && custMode === 'guest';
    el('custHint').textContent = custMode === 'guest'
      ? 'No password needed. Just tell us your name (you can also skip this). You can see your order status on this device.'
      : custMode === 'signin' ? 'Log in to see your orders and their status on any device.'
      : 'Create an account so your login is saved and you can track your orders on any device.';
  }
  function showRole(role) {
    loginRole = role;
    el('roleTabs').querySelectorAll('.choice').forEach(b => b.classList.toggle('selected', b.dataset.role === role));
    el('loginCustomer').hidden = role !== 'customer';
    applyMode();
    el('loginError').textContent = '';
  }
  el('custMode').addEventListener('click', e => {
    const b = e.target.closest('.choice');
    if (!b) return;
    custMode = b.dataset.mode;
    applyMode();
    el('loginError').textContent = '';
  });
  el('roleTabs').addEventListener('click', e => {
    const b = e.target.closest('.choice');
    if (b) showRole(b.dataset.role);
  });

 
  function openLogin(gate) {
    gateMode = gate;
    el('loginTitle').textContent = gate ? 'Welcome to Pearl & Co. 🧋' : 'Login';
    el('loginCancel').hidden = gate;
    custMode = 'guest';
    showRole('customer');
    el('loginName').value = '';
    el('loginUser').value = '';
    el('loginPass').value = '';
    openDialog('loginDialog');
  }
  // On the welcome screen the Esc key cannot close the popup
  el('loginDialog').addEventListener('cancel', e => { if (gateMode) e.preventDefault(); });

  loginBtn.addEventListener('click', () => {
    if (!session) {
      openLogin(false);
    } else {
      const roleName = { owner: 'Owner', staff: 'Staff', customer: 'Customer' }[session.role];
      el('acctInfo').textContent = 'Signed in as ' + (session.name || 'Guest') + ' (' + roleName + ')';
      el('acctDash').hidden = session.role === 'customer';
      openDialog('acctDialog');
    }
  });

  el('loginCancel').addEventListener('click', () => el('loginDialog').close());

  el('loginGo').addEventListener('click', async () => {
    const goBtn = el('loginGo');
    if (loginRole === 'customer') {
      if (custMode === 'guest') {
        gateMode = false;
        setSession({ role: 'customer', name: el('loginName').value.trim() });
        el('loginDialog').close();
        startMine();
        return;
      }
      const cEmail = el('loginUser').value.trim(), cPass = el('loginPass').value, cName = el('loginName').value.trim();
      if (!cEmail || !cPass) { el('loginError').textContent = 'Enter your email and password.'; return; }
      if (custMode === 'signup' && (!cName || cPass.length < 6)) {
        el('loginError').textContent = 'Enter your name and a password of 6+ characters.';
        return;
      }
      goBtn.disabled = true;
      goBtn.textContent = 'Please wait...';
      try {
        const u = custMode === 'signup' ? await store.customerSignUp(cName, cEmail, cPass) : await store.customerSignIn(cEmail, cPass);
        gateMode = false;
        setSession({ role: 'customer', name: u.name, uid: u.uid });
        el('loginPass').value = '';
        el('loginDialog').close();
        startMine();
      } catch (err) {
        const c = err && err.code;
        el('loginError').textContent = c === 'auth/email-already-in-use' ? 'That email already has an account. Choose Log in.'
          : c === 'auth/weak-password' ? 'Password needs 6+ characters.'
          : c === 'auth/invalid-email' ? 'That email is not valid.'
          : c === 'auth/network-request-failed' ? 'Could not connect. Open the site from your Netlify link.'
          : 'Wrong email or password.';
      }
      goBtn.disabled = false;
      goBtn.textContent = 'Continue';
      return;
    }

    const user = el('loginUser').value.trim();
    const pass = el('loginPass').value;
    let role = null;
    goBtn.disabled = true;
    goBtn.textContent = 'Checking...';
    try {
      role = await store.login(user, pass);
      if (!role) el('loginError').textContent = 'Wrong email or password, or this account has no staff access.';
    } catch (err) {
      el('loginError').textContent = 'Could not connect. Open the site from your Netlify link (or Go Live), not by double-clicking the file.';
    }
    goBtn.disabled = false;
    goBtn.textContent = 'Continue';

    if (!role) return;
    if (loginRole === 'owner' && role !== 'owner') {
      el('loginError').textContent = 'This is not an owner account.';
      store.logout().catch(() => {});
      return;
    }
    gateMode = false;
    setSession({ role: role, name: user.split('@')[0], user: user });
    el('loginPass').value = '';
    el('loginDialog').close();
    openDashboard();
  });


  el('acctClose').addEventListener('click', () => el('acctDialog').close());
  el('acctDash').addEventListener('click', () => { el('acctDialog').close(); openDashboard(); });
  el('acctLogout').addEventListener('click', () => {
    if (session && (session.uid || isAdmin())) store.logout().catch(() => {});
    stopMine();
    setSession(null);
    el('acctDialog').close();
    el('dashDialog').close();
  });

 
  function isAdmin() { return !!session && (session.role === 'staff' || session.role === 'owner'); }

  let tab = 'board';
  let orders = [];
  let soldOut = new Set();
  let knownIds = null;          
  let freshIds = new Set();    
  let lastSnapshot = '';
  let loading = false;
  let soundOn = true;
  let histQuery = '';
  let dashTimer = null;

  function showAlert(msg) {
    const box = el('dashAlert');
    box.textContent = msg || '';
    box.hidden = !msg;
  }

  function beep() {
    if (!soundOn) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      osc.connect(gain);
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
      setTimeout(() => ctx.close(), 900);
    } catch (err) { /* no sound available */ }
  }

  function openDashboard() {
    if (!isAdmin()) return;
    const owner = session.role === 'owner';
    el('admRole').textContent = (owner ? 'Owner' : 'Staff') + ': ' + session.name;
    el('tabSales').hidden = !owner;
    el('tabStaff').hidden = !owner;
    knownIds = null;
    lastSnapshot = '';
    showAlert('');
    showTab('board');
    openDialog('dashDialog');
    refreshOrders(true);
    clearInterval(dashTimer);
    dashTimer = setInterval(() => refreshOrders(false), REFRESH_MS);
  }

  el('dashDialog').addEventListener('close', () => {
    clearInterval(dashTimer);
    store.stop();   
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
  });
  el('dashClose').addEventListener('click', () => el('dashDialog').close());
  el('dashRefresh').addEventListener('click', () => refreshOrders(true));

  el('soundToggle').addEventListener('click', () => {
    soundOn = !soundOn;
    el('soundToggle').textContent = soundOn ? '🔔 Sound on' : '🔕 Sound off';
    if (soundOn) beep();
  });

  el('fsToggle').addEventListener('click', () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    } catch (err) { /* ignore */ }
  });
  document.addEventListener('fullscreenchange', () => {
    el('fsToggle').textContent = document.fullscreenElement ? '⛶ Exit full screen' : '⛶ Full screen';
  });

  
  el('dashTabs').addEventListener('click', e => {
    const b = e.target.closest('.adm-tab');
    if (b) showTab(b.dataset.tab);
  });
  const PANES = { board: 'paneBoard', history: 'paneHistory', menu: 'paneMenu', sales: 'paneSales', staff: 'paneStaff' };

  function showTab(name) {
    tab = name;
    el('dashTabs').querySelectorAll('.adm-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    Object.keys(PANES).forEach(k => { el(PANES[k]).hidden = k !== name; });
    renderCurrent();
  }

  function renderCurrent() {
    updateBadge();
    if (tab === 'board') renderBoard();
    else if (tab === 'history') renderHistory();
    else if (tab === 'menu') renderMenu();
    else if (tab === 'sales') renderSales();
    else if (tab === 'staff') loadStaff();
  }

 
  async function refreshOrders(force) {
    if (!isAdmin() || !el('dashDialog').open || loading) return;
    loading = true;
    try {
      const list = await store.listOrders();
      const ids = new Set(list.map(o => o.id));
      if (knownIds) {
        const fresh = list.filter(o => !knownIds.has(o.id) && o.status === 'New');
        if (fresh.length) {
          fresh.forEach(o => freshIds.add(o.id));
          beep();
          setTimeout(() => { freshIds.clear(); if (tab === 'board') renderBoard(); }, 10000);
        }
      }
      knownIds = ids;

      const snapshot = JSON.stringify(list);
      if (force || snapshot !== lastSnapshot) {
        lastSnapshot = snapshot;
        orders = list;
        if (tab !== 'staff' && tab !== 'menu') renderCurrent(); else updateBadge();
      }
      showAlert('');
      const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
      el('dashUpdated').textContent = 'Live: new orders appear by themselves \u00b7 checked ' + time;
    } catch (err) {
      showAlert('Could not load the orders. Check your internet, then press Refresh.');
    }
    loading = false;
  }

  function updateBadge() {
    const n = orders.filter(o => o.status === 'New').length;
    el('newBadge').hidden = n === 0;
    el('newBadge').textContent = String(n);
  }

  async function changeStatus(o, status) {
    try {
      await store.setStatus(o.id, status);
      o.status = status;
      lastSnapshot = '';
      renderCurrent();
    } catch (err) {
      showAlert('Could not change the status. Check your internet and try again.');
    }
  }

  
  const slug = s => String(s).toLowerCase().replace(/\s+/g, '-');
  const COLUMNS = [
    { key: 'New', title: 'New', oldestFirst: true, match: o => o.status === 'New' },
    { key: 'Preparing', title: 'Preparing', oldestFirst: true, match: o => o.status === 'Preparing' },
    { key: 'Ready', title: 'Ready for pickup', oldestFirst: true, match: o => o.status === 'Ready' },
    { key: 'Done', title: 'Done today', oldestFirst: false,
      match: o => (o.status === 'Picked up' || o.status === 'Cancelled') && o.date === todayKey() }
  ];

  function renderBoard() {
    const board = el('board');
    board.innerHTML = '';
    COLUMNS.forEach(col => {
      let list = orders.filter(col.match);
      if (col.oldestFirst) list = list.slice().reverse();   // oldest order first
      const box = h('div', 'col col-' + col.key.toLowerCase());
      const head = h('div', 'col-head');
      head.append(h('strong', '', col.title), h('span', 'col-count', String(list.length)));
      box.appendChild(head);
      if (!list.length) box.appendChild(h('p', 'col-empty', 'Nothing here'));
      list.forEach(o => box.appendChild(orderCard(o)));
      board.appendChild(box);
    });
  }

  function orderCard(o) {
    const card = h('div', 'ocard s-' + slug(o.status) + (freshIds.has(o.id) ? ' fresh' : ''));
    const top = h('div', 'ocard-top');
    const when = new Date(o.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    top.append(h('strong', '', '#' + o.number + ' \u00b7 ' + o.name), h('small', '', when));
    const meta = h('div', 'ocard-meta', o.phone + ' \u00b7 Ready in ' + o.pickup);
    const lines = h('ul', 'ocard-lines');
    o.lines.forEach(l => lines.appendChild(h('li', '', l)));

    const foot = h('div', 'ocard-foot');
    foot.appendChild(h('strong', '', '\u20b1' + o.total));
    const btns = h('div', 'ocard-btns');
    if (NEXT[o.status]) {
      const next = h('button', 'solid small', NEXT_LABEL[o.status]);
      next.addEventListener('click', () => changeStatus(o, NEXT[o.status]));
      btns.appendChild(next);
    }
    if (o.status !== 'Picked up' && o.status !== 'Cancelled') {
      const cancel = h('button', 'ghost small', 'Cancel');
      cancel.addEventListener('click', () => {
        if (confirm('Cancel order #' + o.number + ' of ' + o.name + '?')) changeStatus(o, 'Cancelled');
      });
      btns.appendChild(cancel);
    } else {
      btns.appendChild(h('span', 'pill s-' + slug(o.status), o.status));
    }
    foot.appendChild(btns);
    card.append(top, meta, lines, foot);
    return card;
  }


  el('histSearch').addEventListener('input', e => { histQuery = e.target.value; renderHistory(); });

  function renderHistory() {
    const q = histQuery.trim().toLowerCase();
    const rows = orders.filter(o => !q ||
      String(o.number).indexOf(q) !== -1 || o.name.toLowerCase().indexOf(q) !== -1 ||
      String(o.phone).indexOf(q) !== -1 || o.lines.join(' ').toLowerCase().indexOf(q) !== -1);
    const body = el('histBody');
    body.innerHTML = '';
    rows.forEach(o => {
      const tr = document.createElement('tr');
      const when = o.date + ' ' + new Date(o.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const items = h('td');
      o.lines.forEach(l => items.appendChild(h('div', '', l)));
      const who = h('td');
      who.append(h('div', '', o.name), h('small', '', o.phone));
      const status = h('td');
      status.appendChild(h('span', 'pill s-' + slug(o.status), o.status));
      tr.append(h('td', '', when), h('td', '', '#' + o.number), who, items, h('td', '', '\u20b1' + o.total), status);
      body.appendChild(tr);
    });
    el('histCount').textContent = rows.length + ' of ' + orders.length + ' orders';
  }


  function menuItems() {
    return [...document.querySelectorAll('.item')].map(item => {
      const t = document.querySelector('.tab[data-cat="' + item.dataset.cat + '"]');
      return { name: item.querySelector('h3').textContent, cat: t ? t.textContent : item.dataset.cat };
    });
  }

  function renderMenu() {
    const grid = el('menuGrid');
    grid.innerHTML = '';
    menuItems().forEach(m => {
      const out = soldOut.has(m.name);
      const card = h('div', 'mcard' + (out ? ' out' : ''));
      card.append(h('strong', '', m.name), h('small', '', m.cat + (out ? ' \u00b7 SOLD OUT' : ' \u00b7 Available')));
      const btn = h('button', out ? 'solid small' : 'ghost small', out ? 'Mark available' : 'Mark sold out');
      btn.addEventListener('click', async () => {
        try {
          await store.setSoldOut(m.name, !out);
          if (out) soldOut.delete(m.name); else soldOut.add(m.name);
          applySoldOut();
          renderMenu();
        } catch (err) {
          showAlert('Could not update the menu. Check your internet and try again.');
        }
      });
      card.appendChild(btn);
      grid.appendChild(card);
    });
  }

  // On the customer side: grey out and disable sold-out items
  function applySoldOut() {
    document.querySelectorAll('.item').forEach(item => {
      const out = soldOut.has(item.querySelector('h3').textContent);
      item.classList.toggle('soldout', out);
      const btn = item.querySelector('.add');
      btn.disabled = out;
      btn.textContent = out ? 'Sold out' : 'Add';
    });
  }
  async function loadSoldOut() {
    try {
      soldOut = new Set(await store.getSoldOut());
      applySoldOut();
      if (tab === 'menu' && el('dashDialog').open) renderMenu();
    } catch (err) { /* keep what we had */ }
  }

  // ----- Sales (owner) -----
  function renderSales() {
    const s = computeSales(orders, todayKey(), dayKeysBack(7, new Date()));
    const peso = n => '\u20b1' + Number(n).toLocaleString();
    const grid = el('statGrid');
    grid.innerHTML = '';
    [
      [peso(s.todaySales), 'Sales today (' + s.todayOrders + ' orders)'],
      [peso(s.weekSales), 'Sales, last 7 days (' + s.weekOrders + ' orders)'],
      [peso(s.allSales), 'Sales, all orders (' + s.allOrders + ')'],
      [peso(s.avg), 'Average per order']
    ].forEach(pair => {
      const box = h('div', 'stat');
      box.append(h('b', '', pair[0]), h('span', '', pair[1]));
      grid.appendChild(box);
    });

    const bars = el('dayBars');
    bars.innerHTML = '';
    const max = Math.max.apply(null, s.perDay.map(d => d.sales).concat([1]));
    s.perDay.forEach(d => {
      const row = h('div', 'bar-row');
      const label = new Date(d.day + 'T00:00:00').toLocaleDateString([], { weekday: 'short', month: 'numeric', day: 'numeric' });
      const track = h('div', 'bar-track');
      const bar = h('div', 'bar');
      bar.style.width = Math.round(d.sales / max * 100) + '%';
      track.appendChild(bar);
      row.append(h('span', '', label), track, h('span', '', peso(d.sales) + ' \u00b7 ' + d.orders));
      bars.appendChild(row);
    });

    const best = el('bestList');
    best.innerHTML = '';
    if (!s.top.length) best.appendChild(h('li', '', 'No sales yet.'));
    s.top.forEach(t => best.appendChild(h('li', '', t.name + ' \u2014 ' + t.qty + ' sold')));
  }

  el('exportCsv').addEventListener('click', () => {
    const blob = new Blob(['\ufeff' + buildCsv(orders)], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'pearl-and-co-orders-' + todayKey() + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  });

  // ----- Staff accounts (owner) -----
  async function loadStaff() {
    el('staffNote').textContent =
      'Staff can see and update orders and mark items sold out. Only you (the owner) can see Sales and manage staff.';
    el('staffError').textContent = '';
    try {
      renderStaff(await store.listStaff());
    } catch (err) {
      el('staffError').textContent = 'Could not load the staff list.';
    }
  }

  function renderStaff(names) {
    const ul = el('staffList');
    ul.innerHTML = '';
    names.forEach(n => {
      const li = h('li', 'staff-row');
      const rm = h('button', 'remove', 'Remove');
      rm.type = 'button';
      rm.addEventListener('click', async () => {
        if (!confirm('Remove staff account "' + n + '"?')) return;
        try { await store.removeStaff(n); loadStaff(); }
        catch (err) { el('staffError').textContent = 'Could not remove. Try again.'; }
      });
      li.append(h('span', '', n), rm);
      ul.appendChild(li);
    });
    if (!names.length) ul.appendChild(h('li', 'staff-row', 'No staff accounts yet.'));
  }

  el('staffAdd').addEventListener('click', async () => {
    const user = el('staffUser').value.trim();
    const pass = el('staffPass').value;
    const err = el('staffError');
    err.textContent = '';
    try {
      const r = await store.addStaff(user, pass);
      if (!r || !r.ok) { err.textContent = (r && r.error) || 'Could not add this account.'; return; }
      el('staffUser').value = '';
      el('staffPass').value = '';
      loadStaff();
    } catch (e) {
      err.textContent = 'Could not reach the server. Try again.';
    }
  });


  const LABELS = {
    'New': 'Order received. Waiting for the shop.', 'Preparing': 'Your order is being prepared.',
    'Ready': 'Ready for pickup! \ud83c\udf89', 'Picked up': 'Picked up. Thank you!', 'Cancelled': 'This order was cancelled.'
  };
  const STEPS = ['New', 'Preparing', 'Ready', 'Picked up'];
  let myOrders = [], myOff = null, lastSeen = {};
  const myBtn = document.createElement('button');
  myBtn.type = 'button';
  myBtn.className = 'login-btn';
  myBtn.hidden = true;
  loginBtn.before(myBtn);

  function updateMyBtn() {
    myBtn.hidden = isAdmin() || !(myOrders.length || (session && session.uid));
    const ready = myOrders.some(o => o.status === 'Ready');
    myBtn.textContent = ready ? 'Order ready! \ud83c\udf89' : 'My orders';
    myBtn.style.background = ready ? '#cdeed7' : '';
  }
  function notifyReady(o) {
    beep();
    const msg = 'Order #' + o.number + ' is ready for pickup! \ud83c\udf89';
    if (typeof showToast === 'function') showToast(msg, 6000); else alert(msg);
  }
  async function startMine() {
    stopMine();
    if (isAdmin()) return;
    try {
      myOff = await store.watchMine(list => {
        list.forEach(o => {
          if (lastSeen[o.id] && lastSeen[o.id] !== o.status && o.status === 'Ready') notifyReady(o);
          lastSeen[o.id] = o.status;
        });
        myOrders = list;
        updateMyBtn();
        if (el('myDialog').open) renderMine();
      });
    } catch (err) { /* offline: try again next time */ }
    updateMyBtn();
  }
  function stopMine() {
    if (myOff) { myOff(); myOff = null; }
    myOrders = [];
    lastSeen = {};
    updateMyBtn();
  }
  function renderMine() {
    const ul = el('myList');
    ul.innerHTML = '';
    el('myNote').textContent = session && session.uid
      ? 'Your orders update live. You will see a message when an order is ready.'
      : 'Orders made on this device. Log in or sign up to see them on any device.';
    if (!myOrders.length) ul.appendChild(h('li', 'hint', 'No orders yet.'));
    myOrders.forEach(o => {
      const li = h('li', 'my-card s-' + slug(o.status));
      const top = h('div', 'my-top');
      top.append(h('strong', '', 'Order #' + o.number),
        h('small', '', o.date + ' ' + new Date(o.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })));
      const steps = h('div', 'steps');
      if (o.status === 'Cancelled') steps.appendChild(h('span', 'pill s-cancelled', 'Cancelled'));
      else STEPS.forEach((st, i) => steps.appendChild(h('span',
        'step' + (i <= STEPS.indexOf(o.status) ? ' done' : '') + (st === o.status ? ' now' : ''), st)));
      const lines = h('ul', 'ocard-lines');
      (o.lines || []).forEach(l => lines.appendChild(h('li', '', l)));
      li.append(top, steps, h('p', 'my-msg', LABELS[o.status] || o.status), lines, h('strong', '', 'Total: \u20b1' + o.total));
      ul.appendChild(li);
    });
  }
  myBtn.addEventListener('click', () => { renderMine(); openDialog('myDialog'); });
  el('myClose').addEventListener('click', () => el('myDialog').close());

  window.sendOrder = order => store.addOrder(order).then(r => { if (r && r.id) startMine(); return r; });


  window.onOrderPlaced = order => {
    store.addOrder(order, true).then(r => {
      if (r && r.id) startMine();
      if (r && r.failed) {
        const list = load(localStorage, 'pc_pending', []);
        list.push(order);
        save(localStorage, 'pc_pending', list);
      }
    });
  };
  (async function retryPending() {
    const list = load(localStorage, 'pc_pending', []);
    if (!list.length) return;
    const left = [];
    for (const o of list) { const r = await store.addOrder(o, true); if (r && r.failed) left.push(o); }
    save(localStorage, 'pc_pending', left);
  })();

  updateLoginBtn();
  if (session && session.role === 'customer' && session.name && el('custName')) el('custName').value = session.name;

  loadSoldOut();
  setInterval(loadSoldOut, SOLDOUT_MS);


  (async function startup() {
    try {
      const f = await Promise.race([ready, new Promise((_, no) => setTimeout(no, 2500))]);
      const user = f.auth.currentUser;
      if (user && !session) {
        const role = await roleOf(f, user.uid);
        const nm = role ? user.email.split('@')[0] : (user.displayName || user.email.split('@')[0]);
        setSession({ role: role || 'customer', name: nm, user: user.email, uid: user.uid });
      }
      if (!user && session && (isAdmin() || session.uid)) setSession(null);   
    } catch (err) { /* slow or offline */ }
  
    if (!session) openLogin(true);
    startMine();
  })();
})();