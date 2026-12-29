{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const CATS = { cake: 'เค้ก', bread: 'ขนมปัง', tart: 'ทาร์ต', other: 'อื่น ๆ' };
const KINDS = { material: ['วัตถุดิบ', 'flour'], pack: ['บรรจุภัณฑ์', 'box'], resale: ['ขนมมาขายต่อ', 'bag'], ship: ['ค่าส่ง', 'truck'], util: ['น้ำ ไฟ แก๊ส', 'bulb'], tool: ['อุปกรณ์', 'bowl'], other: ['อื่น ๆ', 'receipt'] };
const SWEETS = { cake: ['shortcake', 'choco', 'matcha', 'cheesecake', 'roll', 'cupcake'], bread: ['loaf', 'croissant', 'melonpan', 'bun', 'baguette'], tart: ['strawtart', 'eggtart', 'bluetart', 'lemontart'], other: ['cookie', 'donut'] };
const kind = k => Object.hasOwn(KINDS, k) ? KINDS[k] : KINDS.other;
const cat = c => Object.hasOwn(CATS, c) ? c : 'other';
const num = v => { const s = String(v).replace(/[,฿\s]/g, ''); return s === '' ? 0 : /^\d+(\.\d+)?$/.test(s) ? +s : NaN; };
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const N = v => Number.isFinite(+v) ? +v : 0;
const baht = n => { n = r2(n); return (n < 0 ? '−' : '') + '฿' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }); };
const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dt = s => { const [y, m, d] = s.split('-'); return new Date(+y, m - 1, +(d || 1)); };
const fmt = (s, o) => dt(s).toLocaleDateString('th-TH-u-ca-buddhist', o);
const monthName = s => fmt(s, { month: 'long', year: 'numeric' }).replace('พ.ศ. ', '');
const be = y => +y + 543;
const addMonth = (m, n) => { const d = dt(m); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const S = { view: 'sell', month: iso().slice(0, 7), cat: 'all', type: 'all', q: '', cart: [], editSale: null, editBuy: null, kind: 'material', sTouched: false, bTouched: false,
  products: [], years: {}, ready: {}, state: 'loading', demo: null, p: null };
let db = null;
const products = () => S.demo ? S.demo.products : S.products;
const allTx = () => S.demo ? S.demo.tx : Object.values(S.years).flat();
const inMonth = m => allTx().filter(t => t.date.slice(0, 7) === m);
const loaded = () => S.demo || S.state === 'live' || S.products.length > 0;

// ---------- ที่เก็บข้อมูล ----------
async function put(col, id, data) {
  if (S.demo) { const a = S.demo[col], i = a.findIndex(x => x.id === id), v = { ...data, id }; i < 0 ? a.push(v) : a[i] = v; render(); return; }
  if (!db || S.state !== 'live') throw { code: 'offline' };
  await db.collection(col).doc(id).set(data);
}
async function del(col, id) {
  if (S.demo) { S.demo[col] = S.demo[col].filter(x => x.id !== id); render(); return; }
  if (!db || S.state !== 'live') throw { code: 'offline' };
  await db.collection(col).doc(id).delete();
}
const why = e => ({ offline: 'ยังไม่ได้เชื่อมกับสมุดบันทึก รอสักครู่แล้วลองใหม่นะคะ', auth: 'ต้องใส่รหัสผ่านอีกครั้งก่อนบันทึกค่ะ', invalid: 'ข้อมูลนี้บันทึกไม่ได้ค่ะ' })[e?.code] || 'ยังบันทึกไม่ได้ ลองใหม่อีกครั้งนะคะ';
const fail = e => { S.err = why(e); toast(S.err); };
const clean = t => ({ ...t, date: /^\d{4}-\d\d-\d\d$/.test(t.date) ? t.date : '1970-01-01', total: N(t.total), items: Array.isArray(t.items) ? t.items : [] });
let slow = 0;
function dead() { clearTimeout(slow); S.state = 'off'; render(); }
function year(y) {
  if (!db || y in S.years) return;
  S.years[y] = [];
  db.collection('tx').where('date', '>=', y + '-01-01').where('date', '<=', y + '-12-31').onSnapshot(s => {
    S.years[y] = s.docs.map(d => clean({ ...d.data(), id: d.id })); if (!s.metadata.fromCache) S.ready[y] = 1; render();
  }, dead);
}
const need = () => { const y = +S.month.slice(0, 4); year(y); year(+addMonth(S.month, -1).slice(0, 4)); };
async function connect() {
  $('photoBox').hidden = $('csv').hidden = false;
  if (!Store.ready) return dead();
  await Store.signIn(); $('out').hidden = false;
  slow = setTimeout(() => { if (S.state === 'loading') { S.state = 'slow'; render(); } }, 10000);
  db = Store;
  db.collection('products').onSnapshot(s => {
    S.products = s.docs.map(d => ({ ...d.data(), id: d.id }));
    if (!s.metadata.fromCache) { clearTimeout(slow); S.state = 'live'; }
    render();
  }, dead);
  year(new Date().getFullYear()); need();
}

// ---------- ข้อมูลตัวอย่าง (อยู่ในหน้าจอเท่านั้น ไม่บันทึก) ----------
function demo() {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  const products = [['shortcake', 'cake', 95, 42], ['choco', 'cake', 90, 40], ['cheesecake', 'cake', 110, 55], ['cupcake', 'cake', 45, 18], ['croissant', 'bread', 55, 24], ['melonpan', 'bread', 35, 13], ['loaf', 'bread', 65, 26], ['strawtart', 'tart', 75, 33], ['eggtart', 'tart', 30, 12], ['bluetart', 'tart', 80, 36]]
    .map(([a, c, price, cost], i) => ({ id: 'd' + i, name: ART[a][0], cat: c, art: a, price, cost, at: i }));
  const tx = [], now = new Date(), M = now.getMonth();
  for (let b = 11; b >= 0; b--) {
    const f = new Date(now.getFullYear(), M - b, 1), last = b ? new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate() : now.getDate(), day = d => iso(new Date(f.getFullYear(), f.getMonth(), Math.min(d, last)));
    const n = Math.max(3, Math.round((12 + (11 - b)) * last / 30));
    for (let i = 0; i < n; i++) {
      const items = [...new Set([pick(products), pick(products)])].map(p => ({ pid: p.id, name: p.name, cat: p.cat, art: p.art, price: p.price, qty: 1 + Math.floor(rnd() * 4) }));
      tx.push({ id: uid(), type: 'sale', date: i ? day(1 + Math.floor(rnd() * last)) : day(last), items, discount: 0, total: items.reduce((a, x) => a + x.qty * x.price, 0), note: pick(['', '', 'ลูกค้าหน้าร้าน', 'สั่งทางไลน์']), at: i });
    }
    const big = b === 7 ? 2600 : 0;
    [['material', 'แป้งเค้กและเนย', '3 กก.', 1450, 2], ['material', 'สตรอว์เบอร์รี', '2 กก.', 680, 9], ['pack', 'กล่องเค้ก', '50 ใบ', 390, 4], ['ship', 'ค่าส่งลูกค้า', '', 260, 15], ['util', 'ค่าไฟเตาอบ', '', 420, 25]].forEach(([c, name, qty, t, d], i) => (b || d <= last) && tx.push({ id: uid(), type: 'buy', date: day(d), cat: c, name, qty, total: Math.round(t * (.8 + rnd() * .4)), note: '', at: i }));
    if (big) tx.push({ id: uid(), type: 'buy', date: day(12), cat: 'tool', name: 'เครื่องตีแป้ง', qty: '1 เครื่อง', total: big, note: '', at: 9 });
  }
  return { products, tx };
}

// ---------- ส่วนแสดงผล ----------
const pic = p => { const u = p.photo && Store.photo(p.photo, render); return u ? `<img src="${u}" alt="">` : art(p.art); };
const itemPic = x => pic(products().find(p => p.id === x.pid) || x);
const starters = () => `<div class="grid">${Object.entries(SWEETS).flatMap(([c, ks]) => ks.map(k => [c, k])).map(([c, k], i) => `<button type="button" class="pc c-${c}" data-start="${k}" data-c="${c}" style="--i:${i}"><span class="pw">${art(k)}</span><span class="pi"><b>${ART[k][0]}</b><span>แตะเพื่อใส่ราคา</span></span></button>`).join('')}</div>`;
const wait = () => `<div class="empty">${art('bowl', 'sleep')}<h3>${S.state === 'off' ? 'เปิดสมุดบันทึกไม่ได้' : 'กำลังเปิดสมุดบันทึก'}</h3><p>${S.state === 'off' ? 'หน้าเว็บนี้ยังไม่ได้เชื่อมกับ Google Sheet ของร้านค่ะ' : 'รอแป๊บเดียวค่ะ'}</p>${S.state === 'off' ? '<button type="button" class="b2" data-demo>ลองดูร้านตัวอย่างก่อน</button>' : ''}</div>`;
const blank = () => `<div class="empty">${art('cupcake')}<h3>เลือกขนมที่ร้านขาย</h3><p>แตะขนมข้างล่างแล้วใส่ราคา เปลี่ยนชื่อได้ตามเมนูของร้านเลยค่ะ</p>${S.demo ? '' : '<button type="button" class="b2" data-demo>ลองดูร้านตัวอย่างก่อน</button>'}${starters()}</div>`;
const set = (id, h) => { const e = $(id); if (e._h !== h) { e._h = h; e.innerHTML = h; } };
const chips = (o, on, k) => Object.entries(o).map(([v, l]) => `<button type="button" data-${k}="${v}" aria-pressed="${v === on}">${l}</button>`).join('');
const card = (p, i, attr, extra) => `<button type="button" class="pc c-${cat(p.cat)}" data-${attr}="${esc(p.id)}" style="--i:${i % 9}"><span class="pw">${pic(p)}</span><span class="pi"><b>${esc(p.name)}</b><span class="pr">${N(p.price) > 0 ? baht(N(p.price)) : 'แตะเพื่อใส่ราคา'}</span>${extra}</span></button>`;
const sorted = () => [...products()].sort((a, b) => Object.keys(CATS).indexOf(cat(a.cat)) - Object.keys(CATS).indexOf(cat(b.cat)) || N(a.at) - N(b.at));
const pl = rows => { let i = 0, o = 0; for (const t of rows) t.type === 'sale' ? i += t.total : o += t.total; return { i: r2(i), o: r2(o), p: r2(i - o) }; };
const cartSum = () => S.cart.reduce((a, x) => a + x.qty * x.price, 0);

function rSell() {
  const ps = sorted(), day = pl(allTx().filter(t => t.date === iso())), mon = pl(inMonth(iso().slice(0, 7)));
  $('sellT').textContent = S.editSale ? 'แก้ไขรายการขาย' : 'วันนี้ขายอะไรดี'; $('cancelEdit').hidden = !S.editSale;
  $('today').textContent = loaded() ? `วันนี้ขายได้ ${baht(day.i)} เดือนนี้${mon.p < 0 ? 'ขาดทุน' : 'กำไร'} ${baht(Math.abs(mon.p))}` : '';
  set('cats', ps.length ? chips({ all: 'ทั้งหมด', ...CATS }, S.cat, 'cat') : '');
  const list = ps.filter(p => S.cat === 'all' || cat(p.cat) === S.cat);
  set('shelf', ps.length ? list.map((p, i) => card(p, i, 'pid', '')).join('') || `<p>ยังไม่มีเมนูในหมวดนี้ค่ะ</p>` : loaded() ? blank() : wait());
  $('shelf').querySelectorAll('[data-pid]').forEach(e => { // ป้ายจำนวนแยกจากการ์ด ภาพจะได้ไม่กระตุก
    const n = S.cart.filter(x => x.pid === e.dataset.pid).reduce((a, x) => a + x.qty, 0); let b = e.querySelector('.bdg');
    if (!n) return b?.remove(); if (!b) { b = document.createElement('span'); b.className = 'bdg'; e.append(b); } b.textContent = n;
  });
  $('cart').hidden = !ps.length && !S.cart.length; rCart();
}
function rCart() {
  set('lines', S.cart.map((x, i) => `<li><b>${esc(x.name)}</b><span class="q"><button type="button" data-dec="${i}" aria-label="ลด ${esc(x.name)}">−</button><output>${x.qty}</output><button type="button" data-inc="${i}" aria-label="เพิ่ม ${esc(x.name)}">+</button></span><label class="lp">ชิ้นละ <input id="lp${i}" data-lp="${i}" inputmode="decimal" value="${x.price}"></label><span class="amt">${baht(x.qty * x.price)}</span></li>`).join('') || '<li class="emp">แตะขนมเพื่อใส่กล่อง</li>');
  const d = num($('sDisc').value), t = cartSum() - (d || 0), n = S.cart.reduce((a, x) => a + x.qty, 0);
  $('sTotal').textContent = baht(Math.max(0, t)); $('sSave').textContent = S.editSale ? 'บันทึกการแก้ไข' : 'บันทึกการขาย';
  $('cartbar').hidden = !n || S.view !== 'sell'; $('cartbar').textContent = `${n} ชิ้น ${baht(Math.max(0, t))} ดูกล่องขนม`;
}
const row = (t, ops) => {
  const s = t.type === 'sale', f = s ? t.items[0] || {} : { art: kind(t.cat)[1] };
  return `<li><span>${s ? itemPic(f) : art(f.art)}</span><div><b>${s ? t.items.map(x => `${esc(x.name).replace(/ (ml|ปอนด์)/g, '\u00a0$1')}\u00a0×\u00a0${N(x.qty)}`).join(', ') : esc(t.name)}</b><small>${[s ? ops ? '' : 'ขาย' : kind(t.cat)[0], s ? N(t.discount) ? 'ลด ' + baht(N(t.discount)) : '' : esc(t.qty), esc(t.note), ops ? '' : fmt(t.date, { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')}</small></div><div><div class="amt ${s ? 'in' : 'out'}">${s ? '+' : '−'}${baht(t.total)}</div>${ops ? `<div class="ops"><button data-edit="${esc(t.id)}">แก้ไข</button><button data-rm="${esc(t.id)}">ลบ</button></div>` : ''}</div></li>`;
};
const byDate = (a, b) => b.date.localeCompare(a.date) || N(b.at) - N(a.at);
function rBuy() {
  $('buyT').textContent = S.editBuy ? 'แก้ไขรายการซื้อ' : 'ซื้ออะไรเข้าร้าน'; $('cancelBuy').hidden = !S.editBuy; $('bSave').textContent = S.editBuy ? 'บันทึกการแก้ไข' : 'บันทึกการซื้อ';
  set('kinds', Object.entries(KINDS).map(([k, [l, a]]) => `<button type="button" data-kind="${k}" aria-pressed="${k === S.kind}">${art(a)}${l}</button>`).join(''));
  const b = allTx().filter(t => t.type === 'buy').sort(byDate);
  set('bNames', [...new Set(b.map(t => t.name))].slice(0, 60).map(n => `<option value="${esc(n)}">`).join(''));
  set('recent', b.slice(0, 6).map(t => row(t)).join('') || '<li class="emp">ยังไม่มีรายการซื้อค่ะ</li>');
}
const found = () => { const q = S.q.trim().toLowerCase(); return inMonth(S.month).filter(t => (S.type === 'all' || t.type === S.type) && (!q || [t.name, t.note, t.qty, t.type === 'buy' ? kind(t.cat)[0] : '', ...t.items.map(x => x.name)].join(' ').toLowerCase().includes(q))).sort(byDate); };
function rHistory() {
  set('hType', chips({ all: 'ทั้งหมด', sale: 'ขาย', buy: 'ซื้อ' }, S.type, 'type'));
  const g = Object.groupBy ? Object.groupBy(found(), t => t.date) : found().reduce((a, t) => ((a[t.date] ??= []).push(t), a), {});
  set('hist', Object.entries(g).map(([d, ts]) => { const x = pl(ts); return `<div class="hday"><p class="day">${fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}${ts.length > 1 ? [x.i ? 'ขาย ' + baht(x.i) : '', x.o ? 'จ่าย ' + baht(x.o) : ''].filter(Boolean).map(v => `<span>${v}</span>`).join('') : ''}</p><ul class="rows">${ts.map(t => row(t, 1)).join('')}</ul></div>`; }).join('')
    || (loaded() ? `<div class="empty">${art('receipt', 'sleep')}<h3>${S.q || S.type !== 'all' ? 'ไม่พบรายการที่ค้นหา' : 'เดือนนี้ยังไม่มีรายการ'}</h3></div>` : wait()));
  $('hist').className = $('hist').querySelector('.hday') ? 'panel hs' : '';
}
function rSummary() {
  const rows = inMonth(S.month), x = pl(rows), pv = pl(inMonth(addMonth(S.month, -1))), y = S.month.slice(0, 4), none = !rows.length;
  if (!loaded()) { $('sumTop').className = 'hero'; }
  $('sumTop').className = 'hero' + (x.p > 0 ? ' good' : '');
  const diff = r2(x.p - pv.p);
  set('sumTop', `${art('shortcake', none ? 'sleep' : x.p < 0 ? 'sad' : 'happy')}<div><h3>${monthName(S.month)} ${none ? 'ยังไม่มีรายการ' : x.p < 0 ? 'ขาดทุน' : 'กำไร'}</h3><p class="big" data-n="${Math.abs(x.p)}">${baht(Math.abs(x.p))}</p></div><dl class="fig"><div><dt>ขายได้</dt><dd>${baht(x.i)}</dd></div><div><dt>จ่ายไป</dt><dd>${baht(x.o)}</dd></div>${x.i ? `<div><dt>กำไรต่อยอดขาย</dt><dd>${(x.p / x.i * 100).toFixed(1).replace('-', '−')}%</dd></div>` : ''}<div><dt>เทียบเดือนก่อน</dt><dd>${diff > 0 ? '+' : ''}${baht(diff)}</dd></div></dl>`);
  const ms = Array.from({ length: 12 }, (_, i) => { const m = `${y}-${String(i + 1).padStart(2, '0')}`; return { m, ...pl(inMonth(m)) }; });
  const max = Math.max(1, ...ms.flatMap(m => [m.i, m.o])), p10 = 10 ** Math.floor(Math.log10(max / 4)), step = Math.max(1, [1, 2, 2.5, 5, 10].map(k => k * p10).find(k => k * 4 >= max) || max / 4), ticks = Math.ceil(max / step), top = step * ticks * 1.1;
  $('yT').textContent = `ขายและจ่ายปี ${be(y)}`; $('tT').textContent = `ตารางทั้งปี ${be(y)}`;
  set('chart', Array.from({ length: ticks + 1 }, (_, i) => `<div class="gl" style="bottom:calc(24px + (100% - 24px) * ${i * step / top})"><span>${(i * step).toLocaleString('en-US')}</span></div>`).join('') + `<div class="bars">${ms.map((m, i) => `<button type="button" data-m="${m.m}" aria-pressed="${m.m === S.month}" aria-label="${monthName(m.m)} ขายได้ ${baht(m.i)} จ่ายไป ${baht(m.o)} ${m.p < 0 ? 'ขาดทุน' : 'กำไร'} ${baht(Math.abs(m.p))}">${m.i ? `<i class="in" style="height:${100 * m.i / top}%;animation-delay:${i * 40}ms"></i>` : ''}${m.o ? `<i class="out" style="height:${100 * m.o / top}%;animation-delay:${i * 40 + 20}ms"></i>` : ''}<span>${m.m.slice(5) * 1}</span></button>`).join('')}</div>`);
  const best = {}, spent = {};
  for (const t of rows) if (t.type === 'sale') { const g = t.items.reduce((a, i) => a + N(i.qty) * N(i.price), 0), k = g ? t.total / g : 0; for (const i of t.items) { const b = best[i.pid || i.name] ??= { ...i, n: 0, v: 0 }; b.n += N(i.qty); b.v += N(i.qty) * N(i.price) * k; } } else spent[t.cat] = (spent[t.cat] || 0) + t.total;
  const bl = Object.values(best).sort((a, b) => b.v - a.v).slice(0, 6), sl = Object.entries(spent).sort((a, b) => b[1] - a[1]);
  set('best', bl.map(b => `<div class="br">${itemPic(b)}<b>${esc(b.name)}</b><em>${baht(b.v)}</em><u style="width:${100 * b.v / (bl[0].v || 1)}%"></u><small>ขาย ${b.n}</small></div>`).join('') || '<p>ยังไม่มียอดขายเดือนนี้ค่ะ</p>');
  $('spent').parentElement.hidden = !sl.length; $('spent').closest('.cols').classList.toggle('solo', !sl.length);
  set('spent', sl.map(([k, v]) => `<div class="br o">${art(kind(k)[1])}<b>${kind(k)[0]}</b><em>${baht(v)}</em><u style="width:${100 * v / (sl[0][1] || 1)}%"></u><small>${Math.round(100 * v / x.o)}%</small></div>`).join('') || '<p>ยังไม่มีรายจ่ายเดือนนี้ค่ะ</p>');
  const a = pl(ms.map(m => ({ type: 'sale', total: m.i })).concat(ms.map(m => ({ type: 'buy', total: m.o })))), c = v => `<td class="${v < 0 ? 'neg' : v > 0 ? 'pos' : ''}">${v > 0 ? '+' : ''}${baht(v)}</td>`;
  set('yTab', `<thead><tr><th>เดือน</th><th>ขายได้</th><th>จ่ายไป</th><th>กำไร/ขาดทุน</th></tr></thead><tbody>${ms.map(m => `<tr><td>${fmt(m.m, { month: 'long' })}</td><td>${baht(m.i)}</td><td>${baht(m.o)}</td>${c(m.p)}</tr>`).join('')}</tbody><tfoot><tr><td>รวม</td><td>${baht(a.i)}</td><td>${baht(a.o)}</td>${c(a.p)}</tr></tfoot>`);
}
function rMenu() {
  const ps = sorted();
  set('menuG', ps.length ? ps.map((p, i) => card(p, i, 'ed', p.cost > 0 && p.price > 0 ? `<span>กำไรชิ้นละ ${baht(N(p.price) - N(p.cost))}</span>` : `<span>${CATS[cat(p.cat)]}</span>`)).join('') : loaded() ? blank() : wait());
}
function render() {
  document.querySelectorAll('main>section').forEach(s => s.hidden = s.id !== 'v-' + S.view);
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + S.view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.querySelectorAll('[data-mp]').forEach(e => { const h = `<button type="button" data-mv="-12" aria-label="ปีก่อนหน้า">«</button><button type="button" data-mv="-1" aria-label="เดือนก่อนหน้า">‹</button><b>${monthName(S.month)}</b><button type="button" data-mv="1" aria-label="เดือนถัดไป">›</button><button type="button" data-mv="12" aria-label="ปีถัดไป">»</button>`; if (e._h !== h) { e._h = h; e.innerHTML = h; } });
  const n = $('note'); n.hidden = !S.demo && S.state !== 'slow';
  set('note', S.demo ? 'กำลังดูร้านตัวอย่าง ข้อมูลในโหมดนี้สมมติขึ้นและไม่ถูกบันทึก <button type="button" data-real>กลับร้านของฉัน</button>' : 'ยังเชื่อมต่อสมุดบันทึกไม่ได้ ข้อมูลที่เห็นอาจไม่ล่าสุด');
  if (!S.sTouched && !S.editSale) $('sDate').value = iso(); if (!S.bTouched && !S.editBuy) $('bDate').value = iso();
  ({ sell: rSell, buy: rBuy, history: rHistory, summary: rSummary, menu: rMenu })[S.view](); if (S.view !== 'sell') $('cartbar').hidden = true;
  keep();
}
function route() { const v = location.hash.slice(1); const nv = ['sell', 'buy', 'history', 'summary', 'menu'].includes(v) ? v : 'sell'; if (nv !== S.view) scrollTo(0, 0); S.view = nv; render(); if (nv === 'summary') count(); }
const go = v => { if (location.hash === '#' + v) route(); else location.hash = v; };

// ---------- ลูกเล่น ----------
let tt = 0;
function toast(msg, undo) { const e = $('toast'); e.textContent = msg; if (undo) { const b = document.createElement('button'); b.textContent = 'เลิกทำ'; b.onclick = () => { e.classList.remove('on'); undo(); }; e.append(b); } e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), undo ? 7000 : 3000); }
function count() { const e = $('sumTop').querySelector('.big'); if (!e || calm.matches) return; const to = +e.dataset.n, t0 = performance.now(); (function f(t) { const k = Math.min(1, Math.max(0, (t - t0) / 700)); e.textContent = baht(k < 1 ? Math.round(to * (1 - (1 - k) ** 3)) : to); if (k < 1 && e.isConnected) requestAnimationFrame(f); })(t0); }
function fly(from) {
  const src = from.querySelector('.pw').firstElementChild, a = src.getBoundingClientRect(), bar = $('cartbar'), tg = bar.offsetParent !== null || getComputedStyle(bar).display !== 'none' && !bar.hidden ? bar : $('boxArt'), b = tg.getBoundingClientRect();
  if (calm.matches) return;
  const c = src.cloneNode(true); c.style.cssText = `position:fixed;z-index:15;pointer-events:none;left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`; document.body.append(c);
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
  c.animate([{ transform: 'none' }, { transform: `translate(${dx * .5}px,${dy * .5 - 90}px) scale(.8) rotate(-14deg)`, offset: .5 }, { transform: `translate(${dx}px,${dy}px) scale(.2) rotate(10deg)`, opacity: .6 }], { duration: 480, easing: 'ease-in-out' }).onfinish = () => { c.remove(); tg.animate([{ transform: 'none' }, { transform: 'scale(1.1,.88)' }, { transform: 'scale(.95,1.08)' }, { transform: 'none' }], 320); };
}
function party() {
  if (calm.matches) return; const col = ['#f0405c', '#ffd23f', '#8fd0e8', '#fff', '#6bb85a', '#5468c4'];
  for (let i = 0; i < 44; i++) { const e = document.createElement('i'); e.style.cssText = `position:fixed;z-index:18;pointer-events:none;left:50%;top:45%;width:7px;height:20px;border-radius:4px;background:${col[i % 6]}`; document.body.append(e);
    const g = Math.random() * 6.283, r = 120 + Math.random() * 260, x = Math.cos(g) * r, y = Math.sin(g) * r - 90; e.animate([{ transform: 'scale(.3)' }, { transform: `translate(${x}px,${y}px) rotate(${r * 2}deg)`, offset: .45 }, { transform: `translate(${x * 1.15}px,${y + 420}px) rotate(${r * 5}deg)`, opacity: 0 }], { duration: 1500 + Math.random() * 500, easing: 'cubic-bezier(.2,.8,.5,1)' }).onfinish = () => e.remove(); }
}

// ---------- ช่องวันที่ ----------
// ข้อความที่เห็นเป็นของเรา ต้องเปลี่ยนตามทุกครั้งที่ค่าเปลี่ยน ทั้งจากผู้ใช้และจากโค้ด
for (const id of ['sDate', 'bDate']) {
  const e = $(id), raw = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const show = () => { const v = raw.get.call(e); e.previousElementSibling.textContent = v ? fmt(v, { day: 'numeric', month: 'short', year: 'numeric' }) : 'เลือกวันที่'; };
  Object.defineProperty(e, 'value', { get() { return raw.get.call(e); }, set(v) { raw.set.call(e, v); show(); } });
  e.addEventListener('input', show); e.addEventListener('change', show); show();
  if (matchMedia('(hover:hover)').matches) e.addEventListener('click', () => { try { e.showPicker(); } catch { /* เบราว์เซอร์เก่าพิมพ์วันที่แทนได้ */ } });
}

// ---------- ขาย ----------
// เลื่อนมาถึงกล่องขนมแล้ว ไม่ต้องมีแถบลอยบังยอดรวมกับปุ่มบันทึก
new IntersectionObserver(([e]) => $('cartbar').classList.toggle('off', e.isIntersecting), { rootMargin: '0px 0px -140px' }).observe($('cart'));
const validDate = s => /^\d{4}-\d\d-\d\d$/.test(s);
function resetSale() { S.cart = []; S.editSale = null; S.sTouched = false; for (const i of ['sDisc', 'sNote']) $(i).value = ''; $('sErr').textContent = ''; }
const busy = async (b, f) => { if (b.disabled) return; b.disabled = true; try { await f(); return true; } catch (e) { fail(e); return false; } finally { b.disabled = false; } };
$('cart').onsubmit = async e => {
  e.preventDefault(); if ($('sSave').disabled) return;
  const disc = num($('sDisc').value), sum = cartSum(), bad = !S.cart.length ? 'ใส่ขนมลงกล่องก่อนนะคะ' : S.cart.some(x => !Number.isFinite(x.price)) ? 'ราคาต่อชิ้นต้องเป็นตัวเลขค่ะ' : Number.isNaN(disc) || disc > sum ? 'ส่วนลดต้องเป็นตัวเลขและไม่เกินยอดรวมค่ะ' : S.sTouched && !validDate($('sDate').value) ? 'เลือกวันที่ขายก่อนนะคะ' : '';
  $('sErr').textContent = bad; if (bad) return;
  const ed = S.editSale, id = ed?.id || uid(), date = S.sTouched || ed ? $('sDate').value : iso(), total = r2(sum - disc);
  if (!validDate(date)) { $('sErr').textContent = 'เลือกวันที่ขายก่อนนะคะ'; return; }
  const ok = await busy($('sSave'), () => put('tx', id, { type: 'sale', date, items: S.cart.map(x => ({ ...x })), discount: disc, total, note: $('sNote').value.trim(), at: ed?.at || Date.now() }));
  if (!ok) { $('sErr').textContent = S.err; return; }
  resetSale(); if (ed) { S.month = date.slice(0, 7); need(); go('history'); toast('แก้ไขรายการขายแล้ว'); } else { render(); party(); toast(`บันทึกการขาย ${baht(total)} แล้ว`); }
};
$('sDate').oninput = () => { S.sTouched = true; keep(); }; $('bDate').oninput = () => { S.bTouched = true; keep(); };
$('sDisc').oninput = () => { $('sErr').textContent = ''; rCart(); keep(); }; $('sNote').oninput = () => keep();
$('lines').addEventListener('change', e => { const i = e.target.dataset.lp; if (i == null) return; const v = num(e.target.value); if (Number.isNaN(v)) { $('sErr').textContent = 'ราคาต่อชิ้นต้องเป็นตัวเลขค่ะ'; e.target.value = S.cart[i].price; return; } $('sErr').textContent = ''; S.cart[i].price = r2(v); rCart(); keep(); });
$('lines').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.lp != null) { e.preventDefault(); e.target.blur(); } });
$('cancelEdit').onclick = () => { resetSale(); go('history'); };
$('cartbar').onclick = () => $('cart').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });

// ---------- ซื้อ ----------
function resetBuy() { S.editBuy = null; S.bTouched = false; for (const i of ['bName', 'bQty', 'bTotal', 'bNote']) $(i).value = ''; $('bErr').textContent = ''; }
$('buyF').onsubmit = async e => {
  e.preventDefault(); if ($('bSave').disabled) return;
  const name = $('bName').value.trim(), total = num($('bTotal').value), ed = S.editBuy, date = S.bTouched || ed ? $('bDate').value : iso();
  $('bErr').textContent = !name ? 'ใส่ชื่อรายการที่ซื้อก่อนนะคะ' : !(total > 0) ? 'ใส่ยอดที่จ่ายเป็นตัวเลขมากกว่า 0 ค่ะ' : !validDate(date) ? 'เลือกวันที่ซื้อก่อนนะคะ' : '';
  if ($('bErr').textContent) return $(!name ? 'bName' : !(total > 0) ? 'bTotal' : 'bDate').focus();
  const ok = await busy($('bSave'), () => put('tx', ed?.id || uid(), { type: 'buy', date, cat: S.kind, name, qty: $('bQty').value.trim(), total: r2(total), note: $('bNote').value.trim(), at: ed?.at || Date.now() }));
  if (!ok) { $('bErr').textContent = S.err; return; }
  resetBuy(); if (ed) { S.month = date.slice(0, 7); need(); go('history'); toast('แก้ไขรายการซื้อแล้ว'); } else { render(); toast(`บันทึกการซื้อ ${baht(total)} แล้ว`); }
};
for (const i of ['bName', 'bQty', 'bTotal', 'bNote']) $(i).oninput = () => { $('bErr').textContent = ''; keep(); };
$('cancelBuy').onclick = () => { resetBuy(); go('history'); };

// ---------- เมนูขนม ----------
let purl = null;
function openP(p) {
  S.p = { id: null, name: '', cat: 'cake', art: 'shortcake', price: '', cost: '', photo: '', file: null, ...p };
  $('pdT').textContent = S.p.id ? 'แก้ไขเมนู' : 'เพิ่มเมนู'; $('pDel').hidden = !S.p.id; $('pErr').textContent = '';
  $('pName').value = S.p.name; $('pPrice').value = S.p.price || ''; $('pCost').value = S.p.cost || ''; $('pFile').value = ''; rP(); if (!$('pd').open) $('pd').showModal();
  (S.p.name && !(S.p.price > 0) ? $('pPrice') : $('pName')).focus();
}
function rP() {
  if (purl) URL.revokeObjectURL(purl); purl = S.p.file ? URL.createObjectURL(S.p.file) : null;
  $('pPic').innerHTML = purl ? `<img src="${purl}" alt="">` : pic(S.p); $('pNoPhoto').hidden = !S.p.file && !S.p.photo;
  $('pCat').innerHTML = chips(CATS, cat(S.p.cat), 'pc');
  $('pArt').innerHTML = Object.values(SWEETS).flat().map(k => `<button type="button" data-pa="${k}" aria-pressed="${k === S.p.art}" aria-label="${ART[k][0]}">${art(k)}</button>`).join('');
}
async function shrink(f) { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 800 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); return new Promise((y, n) => c.toBlob(o => o ? y(o) : n(), 'image/jpeg', .85)); }
$('pFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const me = S.p; try { const o = await shrink(f); if (me !== S.p) return; me.file = o; $('pErr').textContent = ''; rP(); } catch { $('pErr').textContent = 'เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ JPG หรือ PNG นะคะ'; } };
$('pNoPhoto').onclick = () => { S.p.file = null; S.p.photo = ''; $('pFile').value = ''; rP(); };
$('pf').onsubmit = async e => {
  e.preventDefault(); const p = S.p, name = $('pName').value.trim(), price = num($('pPrice').value), cost = num($('pCost').value);
  $('pErr').textContent = !name ? 'ใส่ชื่อขนมก่อนนะคะ' : !(price > 0) ? 'ใส่ราคาขายเป็นตัวเลขมากกว่า 0 ค่ะ' : Number.isNaN(cost) ? 'ต้นทุนต้องเป็นตัวเลขค่ะ' : '';
  if ($('pErr').textContent) return $(!name ? 'pName' : !(price > 0) ? 'pPrice' : 'pCost').focus();
  const ok = await busy($('pSave'), async () => { let photo = p.photo || ''; if (p.file && !S.demo) photo = await Store.addPhoto(p.file); await put('products', p.id || uid(), { name, cat: cat(p.cat), art: p.art, price: r2(price), cost: r2(cost), photo, at: p.at || Date.now() }); });
  if (!ok) { $('pErr').textContent = S.err; return; }
  $('pd').close(); toast(`บันทึก ${name} แล้ว`);
};
$('pX').onclick = () => $('pd').close(); $('addP').onclick = () => openP({});
$('pDel').onclick = async () => { const o = products().find(p => p.id === S.p.id); if (!o) return; if (!await busy($('pDel'), () => del('products', o.id))) return; $('pd').close(); const { id, ...d } = o; toast(`ลบ ${o.name} แล้ว ประวัติขายยังอยู่`, () => put('products', id, d).catch(fail)); };

// ---------- คลิกทั้งหน้า ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.pid) { const p = products().find(x => x.id === d.pid); if (!p) return; if (!(N(p.price) > 0)) return openP(p); const l = S.cart.find(x => x.pid === p.id); l ? l.qty++ : S.cart.push({ pid: p.id, name: p.name, cat: cat(p.cat), art: p.art, price: N(p.price), qty: 1 }); $('sErr').textContent = ''; render(); fly(b); }
  else if (d.inc) { S.cart[d.inc].qty++; render(); $('lines').querySelector(`[data-inc="${d.inc}"]`)?.focus(); }
  else if (d.dec) { if (!--S.cart[d.dec].qty) S.cart.splice(d.dec, 1); render(); $('lines').querySelector(`[data-dec="${d.dec}"]`)?.focus(); }
  else if (d.cat) { S.cat = d.cat; render(); } else if (d.type) { S.type = d.type; render(); }
  else if (d.kind) { S.kind = d.kind; render(); }
  else if (d.mv) { S.month = addMonth(S.month, +d.mv); need(); render(); if (S.view === 'summary') count(); }
  else if (d.m) { S.month = d.m; need(); render(); count(); $('chart').querySelector(`[data-m="${d.m}"]`)?.focus({ preventScroll: true }); }
  else if (d.start) openP({ name: ART[d.start][0], art: d.start, cat: d.c });
  else if (d.ed) openP(products().find(p => p.id === d.ed));
  else if (d.pc) { S.p.cat = d.pc; rP(); } else if (d.pa) { S.p.art = d.pa; rP(); }
  else if ('demo' in d) { S.demo = demo(); resetSale(); resetBuy(); render(); } else if ('real' in d) { S.demo = null; resetSale(); resetBuy(); render(); }
  else if (d.rm) { const t = allTx().find(x => x.id === d.rm); if (!t) return; if (!await busy(b, () => del('tx', t.id))) return; const { id, ...o } = t; toast('ลบรายการแล้ว', () => put('tx', id, o).catch(fail)); }
  else if (d.edit) { const t = allTx().find(x => x.id === d.edit); if (!t) return;
    if (t.type === 'sale') { resetSale(); S.editSale = { id: t.id, at: t.at }; S.cart = t.items.map(x => ({ ...x, qty: N(x.qty), price: N(x.price) })); $('sDate').value = t.date; $('sDisc').value = t.discount || ''; $('sNote').value = t.note || ''; S.cat = 'all'; go('sell'); }
    else { resetBuy(); S.editBuy = { id: t.id, at: t.at }; S.kind = t.cat; $('bName').value = t.name; $('bQty').value = t.qty || ''; $('bTotal').value = t.total; $('bDate').value = t.date; $('bNote').value = t.note || ''; go('buy'); } }
});
$('out').onclick = () => Store.signOut();
$('hQ').oninput = e => { S.q = e.target.value; rHistory(); };
const tip = e => { const b = e.target.closest?.('.bars button'), t = $('tip'); if (!b) { t.hidden = true; return; } const m = b.dataset.m, x = pl(inMonth(m)); t.textContent = `${monthName(m)}\n${baht(x.i)} ขายได้\n${baht(x.o)} จ่ายไป\n${baht(Math.abs(x.p))} ${x.p < 0 ? 'ขาดทุน' : 'กำไร'}`; t.hidden = false; const r = b.getBoundingClientRect(); t.style.left = Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, r.left + r.width / 2 - t.offsetWidth / 2)) + 'px'; t.style.top = Math.max(8, r.top - t.offsetHeight - 6) + 'px'; };
document.addEventListener('pointerover', tip); document.addEventListener('focusin', tip); document.addEventListener('scroll', () => $('tip').hidden = true, { passive: true });
$('csv').onclick = async () => {
  const q = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const lines = [['วันที่', 'ประเภท', 'หมวด', 'รายการ', 'จำนวน', 'ส่วนลด', 'ยอดเงิน (บาท)', 'โน้ต'].map(q).join(',')].concat(found().reverse().map(t => { const s = t.type === 'sale'; return [q(t.date), q(s ? 'ขาย' : 'ซื้อ'), q(s ? [...new Set(t.items.map(x => CATS[cat(x.cat)]))].join(' / ') : kind(t.cat)[0]), q(s ? t.items.map(x => `${x.name} x${x.qty}`).join(', ') : t.name), q(s ? t.items.reduce((a, x) => a + N(x.qty), 0) : t.qty), N(t.discount), s ? t.total : -t.total, q(t.note)].join(','); }));
  try { Store.save(`bakery-${S.month}.csv`, '\ufeff' + lines.join('\r\n')); } catch (e) { toast('ยังไม่ได้ดาวน์โหลดไฟล์ค่ะ'); }
};

// ---------- เก็บสิ่งที่พิมพ์ค้างไว้เมื่อหน้าถูกโหลดใหม่ ----------
const FI = ['sDate', 'sDisc', 'sNote', 'bName', 'bQty', 'bTotal', 'bDate', 'bNote', 'hQ', 'pName', 'pPrice', 'pCost'];
const snap = () => { const { cart, editSale, editBuy, kind, sTouched, bTouched, month, cat, type, q } = S; const { file, ...p } = S.p || {}; return { s: { cart, editSale, editBuy, kind, sTouched, bTouched, month, cat, type, q }, f: Object.fromEntries(FI.map(i => [i, $(i).value])), p: $('pd').open ? p : null, demo: !!S.demo }; };
function keep() { if (begun) try { sessionStorage.setItem('bk_draft', JSON.stringify(snap())); } catch {} }
let begun = false;
function start(d) {
  if (begun) return; begun = true;
  document.querySelectorAll('[data-art]').forEach(e => e.innerHTML = art(e.dataset.art));
  if (d?.s) { Object.assign(S, d.s); if (d.demo) S.demo = demo(); if (d.p) openP(d.p); for (const i of FI) if (d.f?.[i] != null) $(i).value = d.f[i]; }
  addEventListener('hashchange', route); document.addEventListener('visibilitychange', () => { if (!document.hidden) { year(new Date().getFullYear()); render(); } });
  route(); connect();
}
let draft = null; try { draft = JSON.parse(sessionStorage.getItem('bk_draft')); } catch {}
start(draft);
}
