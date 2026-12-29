/**
 * Bakery Homemade: สมุดบันทึกของร้าน เก็บใน Google Sheet ไฟล์นี้
 * หน้าเว็บคุยกับสคริปต์นี้ผ่าน doPost ทุกคำขอต้องมีรหัสเข้าใช้ที่ได้จากการใส่รหัสผ่าน
 * แท็บ ขาย ซื้อ เมนู คือข้อมูลจริง แก้ในชีตแล้วหน้าเว็บเปลี่ยนตาม คอลัมน์ที่ซ่อนไว้ด้านขวาเป็นของระบบ
 * @OnlyCurrentDoc
 */
// h = หัวตาราง, w = ความกว้าง, f = รูปแบบ, hide = เริ่มซ่อนที่คอลัมน์นี้
const TEXT = '@', DATE = 'dd/mm/yyyy', MONEY = '#,##0.00', COUNT = '#,##0', KEY = '0.00';
const TABS = {
  sale: { name: 'ขาย', hide: 9, color: '#3f6fd1', sort: [1, 12, 9], cols: [
    ['date', 'วันที่', 95, DATE], ['note', 'ลูกค้า / โน้ต', 230, TEXT], ['name', 'ขนม', 260, TEXT], ['cat', 'หมวด', 90, TEXT],
    ['qty', 'จำนวน', 70, COUNT], ['price', 'ราคาต่อชิ้น', 95, MONEY], ['discount', 'ส่วนลด', 80, MONEY], ['sum', 'ยอดเงิน', 100, MONEY],
    ['id', 'รหัสบิล', 150, TEXT], ['pid', 'รหัสเมนู', 110, TEXT], ['art', 'ภาพ', 90, TEXT], ['at', 'ลำดับ', 130, KEY]] },
  buy: { name: 'ซื้อ', hide: 7, color: '#e2557a', sort: [1, 8, 7], cols: [
    ['date', 'วันที่', 95, DATE], ['cat', 'หมวด', 120, TEXT], ['name', 'รายการ', 260, TEXT], ['qty', 'จำนวน', 100, TEXT],
    ['total', 'จ่ายไป', 100, MONEY], ['note', 'ร้าน / โน้ต', 230, TEXT], ['id', 'รหัส', 150, TEXT], ['at', 'ลำดับ', 130, KEY]] },
  products: { name: 'เมนู', hide: 6, color: '#cf2447', cols: [
    ['name', 'ชื่อขนม', 260, TEXT], ['cat', 'หมวด', 90, TEXT], ['price', 'ราคาขาย', 95, MONEY], ['cost', 'ต้นทุนต่อชิ้น', 100, MONEY],
    ['margin', 'กำไรต่อชิ้น', 95, MONEY], ['id', 'รหัสเมนู', 130, TEXT], ['photo', 'รหัสรูป', 250, TEXT], ['art', 'ภาพ', 90, TEXT], ['at', 'ลำดับ', 80, KEY]] },
};
const SUMMARY = 'สรุปรายเดือน', GUIDE = 'คู่มือ';
const CATS = { cake: 'เค้ก', bread: 'ขนมปัง', tart: 'ทาร์ต', other: 'อื่น ๆ' };
const KINDS = { material: 'วัตถุดิบ', pack: 'บรรจุภัณฑ์', resale: 'ขนมมาขายต่อ', ship: 'ค่าส่ง', util: 'น้ำ ไฟ แก๊ส', tool: 'อุปกรณ์', other: 'อื่น ๆ' };
const ARTS = { cake: 'shortcake', bread: 'loaf', tart: 'strawtart', other: 'cookie' };
const CHUNK = 30000;
const MAX_FAILS = 10, LOCK_SECONDS = 600, MAX_DEVICES = 20;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🍰 Bakery').addItem('ตั้งรหัสผ่านหน้าเว็บ', 'setPassword').addItem('จัดเรียงและอัปเดตสรุป', 'tidy').addItem('ออกจากระบบทุกเครื่อง', 'signOutAll').addToUi();
}

function setPassword() {
  const ui = SpreadsheetApp.getUi();
  const a = ui.prompt('ตั้งรหัสผ่านหน้าเว็บ', 'อย่างน้อย 8 ตัวอักษร ตั้งใหม่แล้วทุกเครื่องต้องใส่รหัสอีกครั้ง', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const pw = a.getResponseText();
  if (pw.length < 8) { ui.alert('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร ลองใหม่นะคะ'); return; }
  const salt = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperties({ salt: salt, hash: hash_(salt + pw), tokens: '[]' });
  CacheService.getScriptCache().remove('fails');
  ui.alert('ตั้งรหัสผ่านเรียบร้อยแล้วค่ะ');
}

function signOutAll() {
  PropertiesService.getScriptProperties().setProperty('tokens', '[]');
  SpreadsheetApp.getUi().alert('ออกจากระบบทุกเครื่องแล้วค่ะ');
}

// จัดเรียงใหม่และเติมรหัสให้แถวที่พิมพ์เพิ่มเองในชีต
function tidy() {
  if (!sheet_(TABS.sale.name)) return SpreadsheetApp.getUi().alert('ยังไม่ได้ย้ายข้อมูลมาโครงสร้างใหม่ เปิดหน้าเว็บ 1 ครั้งก่อนนะคะ');
  locked_(() => { fill_(); sort_('sale'); sort_('buy'); summary_(); });
}

function doGet() {
  try { ensure_(); return reply_({ ok: true, app: 'bakery-homemade', layout: 2 }); }
  catch (err) { console.error(err); return reply_({ ok: false, error: 'layout' }); }
}

function doPost(e) {
  let out;
  try { ensure_(); out = handle_(JSON.parse(e.postData.contents)); }
  catch (err) { console.error(err); out = { error: 'server' }; }
  return reply_(out);
}

function handle_(q) {
  if (q.action === 'login') return locked_(() => login_(String(q.password || '')));
  if (!signedIn_(q.token)) return { error: 'auth' };
  switch (q.action) {
    case 'load': return load_(q.rev);
    case 'photo': return photo_(String(q.id));
    case 'logout': return locked_(() => logout_(q.token));
    case 'put': return locked_(() => put_(q.col, q.id, q.data));
    case 'del': return locked_(() => del_(q.col, q.id));
    case 'addPhoto': return locked_(() => addPhoto_(q.type, q.base64));
  }
  return { error: 'invalid' };
}

// ---------- เข้าใช้ ----------
function login_(pw) {
  const props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
  const want = props.getProperty('hash');
  if (!want) return { error: 'no_password' };
  const fails = +(cache.get('fails') || 0);
  if (fails >= MAX_FAILS) return { error: 'locked' };
  if (hash_(props.getProperty('salt') + pw) !== want) { cache.put('fails', String(fails + 1), LOCK_SECONDS); return { error: 'password' }; }
  cache.remove('fails');
  const token = Utilities.getUuid() + Utilities.getUuid();
  props.setProperty('tokens', JSON.stringify(tokens_().concat(hash_(token)).slice(-MAX_DEVICES)));
  return { token: token };
}
function logout_(token) {
  PropertiesService.getScriptProperties().setProperty('tokens', JSON.stringify(tokens_().filter(t => t !== hash_(token))));
  return { ok: true };
}
const tokens_ = () => JSON.parse(PropertiesService.getScriptProperties().getProperty('tokens') || '[]');
const signedIn_ = token => typeof token === 'string' && token.length > 30 && tokens_().includes(hash_(token));
const hash_ = s => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));

// ---------- ข้อมูล ----------
const validId_ = id => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);
const sheet_ = name => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
const at_ = (tab, key) => TABS[tab].cols.findIndex(c => c[0] === key);
const num_ = v => { const n = typeof v === 'number' ? v : Number(String(v).replace(/[,฿\s]/g, '')); return isFinite(n) ? n : 0; };
const r2_ = n => Math.round((n + Number.EPSILON) * 100) / 100;
// ข้อความที่ขึ้นต้นเหมือนสูตรต้องไม่กลายเป็นสูตรในชีต
const text_ = v => { v = String(v == null ? '' : v); return /^[=+\-@']/.test(v) ? "'" + v : v; };
const plain_ = v => String(v == null ? '' : v).replace(/^'(?=[=+\-@'])/, '').trim();
const key_ = (map, label, blank) => Object.keys(map).find(k => map[k] === plain_(label) || k === plain_(label)) || blank;

// รับทั้งวันที่จริงในชีตและข้อความ เช่น 28/12/2569 คืนเป็น 2026-12-28
function date_(v) {
  let y, m, d;
  if (Object.prototype.toString.call(v) === '[object Date]') [y, m, d] = Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd').split('-').map(Number);
  else {
    const s = plain_(v), a = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s), b = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (a) [y, m, d] = a.slice(1).map(Number); else if (b) [d, m, y] = b.slice(1).map(Number); else return '';
  }
  if (y > 2400) y -= 543;
  const two = n => String(n).padStart(2, '0');
  return y + '-' + two(m) + '-' + two(d);
}

// วันที่ที่พิมพ์เป็นข้อความหรือปี พ.ศ. ต้องแปลงเป็นวันที่จริงก่อน สูตรสรุปจึงจะนับ
const oddDate_ = v => date_(v) && (Object.prototype.toString.call(v) !== '[object Date]' || v.getFullYear() > 2400);

// แถวในชีตเป็นออบเจกต์ตามชื่อคอลัมน์ row คือเลขแถวจริง แถวที่ไม่มีชื่อรายการถือว่าว่าง
function rows_(tab) {
  const s = sheet_(TABS[tab].name), n = s.getLastRow() - 1, cols = TABS[tab].cols;
  if (n < 1) return [];
  return s.getRange(2, 1, n, cols.length).getValues().map((r, i) => {
    const o = { row: i + 2 };
    cols.forEach((c, k) => o[c[0]] = r[k]);
    return o;
  }).filter(o => plain_(o.name));
}

function read_() {
  const products = rows_('products').map(p => {
    const cat = key_(CATS, p.cat, 'other');
    return { name: plain_(p.name), cat: cat, art: plain_(p.art) || ARTS[cat], price: num_(p.price), cost: num_(p.cost), photo: plain_(p.photo), at: num_(p.at), id: plain_(p.id) };
  });
  const bills = {};
  rows_('sale').forEach(r => (bills[plain_(r.id)] = bills[plain_(r.id)] || []).push(r));
  const sales = Object.keys(bills).map(id => {
    const rs = bills[id].sort((a, b) => num_(b.at) - num_(a.at)), noted = rs.find(r => plain_(r.note));
    const items = rs.map(r => {
      const cat = key_(CATS, r.cat, 'other');
      return { pid: plain_(r.pid), name: plain_(r.name), cat: cat, art: plain_(r.art) || ARTS[cat], price: num_(r.price), qty: r.qty === '' ? 1 : num_(r.qty) };
    });
    const discount = r2_(rs.reduce((a, r) => a + num_(r.discount), 0));
    return { type: 'sale', date: date_(rs[0].date), items: items, discount: discount, total: r2_(items.reduce((a, i) => a + i.qty * i.price, 0) - discount), note: noted ? plain_(noted.note) : '', at: Math.ceil(num_(rs[0].at)), id: id };
  });
  const buys = rows_('buy').map(r => ({ type: 'buy', date: date_(r.date), cat: key_(KINDS, r.cat, 'other'), name: plain_(r.name), qty: plain_(r.qty), total: num_(r.total), note: plain_(r.note), at: num_(r.at), id: plain_(r.id) }));
  return { products: products, tx: sales.concat(buys).filter(t => t.date) };
}
function load_(rev) {
  if (Object.keys(TABS).some(t => rows_(t).some(r => new_(t, r) || t !== 'products' && oddDate_(r.date)))) locked_(() => { fill_(); summary_(); });
  const d = read_(), now = hash_(JSON.stringify(d));
  return now === rev ? { rev: now } : { rev: now, products: d.products, tx: d.tx };
}

// แถวที่คนพิมพ์เพิ่มเองในชีตยังไม่มีรหัส เติมให้เพื่อให้หน้าเว็บแก้ไขและลบได้
// แถวที่ยังไม่ใส่วันที่ถือว่ายังพิมพ์ไม่เสร็จ
const new_ = (tab, r) => !plain_(r.id) && (tab === 'products' || !!date_(r.date));
function fill_() {
  const menu = rows_('products');
  Object.keys(TABS).forEach(tab => {
    const s = sheet_(TABS[tab].name), set = (r, k, v) => s.getRange(r.row, at_(tab, k) + 1).setValue(v);
    if (tab !== 'products') rows_(tab).filter(r => oddDate_(r.date)).forEach(r => set(r, 'date', date_(r.date)));
    rows_(tab).filter(r => new_(tab, r)).forEach((r, i) => {
      set(r, 'id', 'm' + Utilities.getUuid().replace(/-/g, '').slice(0, 15));
      if (r.at === '') set(r, 'at', tab === 'products' ? 1000 + r.row : Date.now() + i);
      if (tab === 'sale') {
        const p = menu.find(m => plain_(m.name) === plain_(r.name));
        if (p && !plain_(r.pid)) { set(r, 'pid', plain_(p.id)); set(r, 'art', plain_(p.art)); }
        if (p && !plain_(r.cat)) set(r, 'cat', plain_(p.cat));
      }
      formulas_(tab, r.row, 1);
    });
  });
  SpreadsheetApp.flush();
}

// ---------- เขียน ----------
const line_ = (tab, o) => TABS[tab].cols.map(c => c[3] === TEXT ? text_(o[c[0]]) : o[c[0]] == null ? '' : o[c[0]]);
function lines_(tab, v) {
  if (tab === 'products') return [line_(tab, { name: v.name, cat: CATS[v.cat] || CATS.other, price: num_(v.price) || '', cost: num_(v.cost) || '', id: v.id, photo: v.photo, art: v.art, at: num_(v.at) })];
  if (tab === 'buy') return [line_(tab, { date: v.date, cat: KINDS[v.cat] || KINDS.other, name: v.name, qty: v.qty, total: num_(v.total), note: v.note, id: v.id, at: num_(v.at) })];
  return v.items.map((x, i) => line_(tab, { date: v.date, note: v.note, name: x.name, cat: CATS[x.cat] || CATS.other, qty: num_(x.qty), price: num_(x.price), discount: i ? '' : num_(v.discount) || '', id: v.id, pid: x.pid, art: x.art, at: num_(v.at) - Math.min(i, 99) / 100 }));
}
function formulas_(tab, row, n) {
  const s = sheet_(TABS[tab].name);
  if (tab === 'sale') s.getRange(row, at_(tab, 'sum') + 1, n, 1).setFormulaR1C1('=RC[-3]*RC[-2]-RC[-1]');
  if (tab === 'products') s.getRange(row, at_(tab, 'margin') + 1, n, 1).setFormulaR1C1('=IF(AND(RC[-2]>0,RC[-1]>0),RC[-2]-RC[-1],"")');
}
function write_(tab, row, lines) {
  const s = sheet_(TABS[tab].name), last = row + lines.length - 1;
  if (last > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), last - s.getMaxRows() + 50);
  const range = s.getRange(row, 1, lines.length, TABS[tab].cols.length);
  range.setNumberFormats(lines.map(() => TABS[tab].cols.map(c => c[3])));
  range.setValues(lines);
  formulas_(tab, row, lines.length);
}
// ใหม่สุดอยู่บนสุด ขนมในบิลเดียวกันอยู่ติดกัน
function sort_(tab) {
  const s = sheet_(TABS[tab].name), n = s.getLastRow() - 1;
  if (n > 1 && TABS[tab].sort) s.getRange(2, 1, n, TABS[tab].cols.length).sort(TABS[tab].sort.map(c => ({ column: c, ascending: false })));
}
const drop_ = (tab, rows) => rows.sort((a, b) => b - a).forEach(r => sheet_(TABS[tab].name).deleteRow(r));
const having_ = (tab, id) => rows_(tab).filter(r => plain_(r.id) === id).map(r => r.row);

function put_(col, id, data) {
  if (!validId_(id) || !data || typeof data !== 'object' || Array.isArray(data) || JSON.stringify(data).length > 45000) return { error: 'invalid' };
  const tab = col === 'products' ? col : col === 'tx' && (data.type === 'sale' || data.type === 'buy') ? data.type : null;
  if (!tab || tab !== 'products' && !/^\d{4}-\d\d-\d\d$/.test(data.date) || tab === 'sale' && !(Array.isArray(data.items) && data.items.length) || tab !== 'sale' && !plain_(data.name)) return { error: 'invalid' };
  const old = having_(tab, id);
  // เขียนของใหม่ก่อนแล้วค่อยลบของเก่า ถ้าสะดุดกลางทางข้อมูลจะไม่หาย
  write_(tab, sheet_(TABS[tab].name).getLastRow() + 1, lines_(tab, Object.assign({}, data, { id: id })));
  drop_(tab, old);
  sort_(tab);
  if (tab !== 'products') summary_();
  return { ok: true };
}
function del_(col, id) {
  if (!validId_(id) || col !== 'products' && col !== 'tx') return { error: 'invalid' };
  (col === 'tx' ? ['sale', 'buy'] : ['products']).forEach(tab => drop_(tab, having_(tab, id)));
  return { ok: true };
}

// แท็บสรุป: หนึ่งแถวต่อเดือน ตัวเลขเป็นสูตรที่คิดจากแท็บขายและซื้อ
function summary_() {
  SpreadsheetApp.flush();
  const s = sheet_(SUMMARY), months = [...new Set(rows_('sale').concat(rows_('buy')).map(r => date_(r.date).slice(0, 7)).filter(Boolean))].sort().reverse();
  const n = s.getLastRow() - 1, now = n < 1 ? [] : s.getRange(2, 1, n, 1).getValues().map(r => date_(r[0]).slice(0, 7)).filter(Boolean);
  if (!months.length || now.join() === months.join()) return;
  if (n > 0) s.getRange(2, 1, n, 4).clear();
  const sum = (tab, c) => `=SUMIFS('${TABS[tab].name}'!C${c},'${TABS[tab].name}'!C1,">="&RC1,'${TABS[tab].name}'!C1,"<"&EDATE(RC1,1))`;
  s.getRange(2, 1, months.length, 1).setNumberFormat('mmm yyyy').setHorizontalAlignment('left').setValues(months.map(m => [m + '-01']));
  s.getRange(2, 2, months.length, 1).setFormulaR1C1(sum('sale', at_('sale', 'sum') + 1));
  s.getRange(2, 3, months.length, 1).setFormulaR1C1(sum('buy', at_('buy', 'total') + 1));
  s.getRange(2, 4, months.length + 1, 1).setFormulaR1C1('=RC[-2]-RC[-1]');
  const end = months.length + 2;
  s.getRange(end, 1).setNumberFormat(TEXT).setValue('รวมทั้งหมด');
  s.getRange(end, 2, 1, 2).setFormulaR1C1('=SUM(R2C:R[-1]C)');
  s.getRange(2, 2, months.length + 1, 3).setNumberFormat('#,##0.00;[Red]-#,##0.00');
  s.getRange(end, 1, 1, 4).setFontWeight('bold').setBackground('#ffe3e8');
}

// ---------- ย้ายจากโครงสร้างเดิม (แท็บ tx และ products ที่เก็บเป็น JSON) ทำครั้งเดียว ----------
function ensure_() {
  if (sheet_('tx') && !sheet_('backup_tx')) locked_(() => { if (sheet_('tx') && !sheet_('backup_tx')) migrate_(); });
}
function migrate_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const old = name => { const s = sheet_(name), n = s.getLastRow() - 1, w = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].indexOf('data') + 1; return n < 1 ? [] : s.getRange(2, w, n, 1).getValues().filter(r => r[0]).map(r => JSON.parse(r[0])); };
  const was = { products: old('products'), tx: old('tx') };
  ss.setSpreadsheetTimeZone('Asia/Bangkok');
  ss.setSpreadsheetLocale('en_GB'); // พิมพ์วันที่แบบ วัน/เดือน/ปี ได้
  // แท็บใหม่ที่ค้างจากรอบที่ไม่สำเร็จ ข้อมูลจริงยังอยู่ที่ tx จึงสร้างทับได้
  Object.keys(TABS).map(t => TABS[t].name).concat(SUMMARY, GUIDE).forEach(n => { const s = sheet_(n); if (s) ss.deleteSheet(s); });
  let i = 0;
  const head = (name, heads, widths, color) => {
    const s = ss.insertSheet(name, i++);
    s.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold').setFontColor('#ffffff').setBackground(color);
    s.setFrozenRows(1); s.setTabColor(color); widths.forEach((w, k) => s.setColumnWidth(k + 1, w));
    return s;
  };
  Object.keys(TABS).forEach(tab => {
    const t = TABS[tab], s = head(t.name, t.cols.map(c => c[1]), t.cols.map(c => c[2]), t.color), n = s.getMaxRows() - 1;
    s.getRange(2, 1, n, t.cols.length).setNumberFormats(Array.from({ length: n }, () => t.cols.map(c => c[3])));
    s.getRange(2, at_(tab, 'cat') + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(Object.values(tab === 'buy' ? KINDS : CATS), true).setAllowInvalid(false).build());
    const src = tab === 'products' ? was.products.slice().sort((a, b) => num_(a.at) - num_(b.at)) : was.tx.filter(x => x.type === tab);
    const lines = [].concat(...src.map(v => lines_(tab, v)));
    if (lines.length) write_(tab, 2, lines);
    sort_(tab);
    s.hideColumns(t.hide, t.cols.length - t.hide + 1);
  });
  head(SUMMARY, ['เดือน', 'ขายได้', 'จ่ายไป', 'กำไร / ขาดทุน'], [130, 120, 120, 130], '#8a6212');
  summary_();
  const g = head(GUIDE, ['แท็บ', 'ใช้ทำอะไร'], [150, 760], '#83505a');
  const guide = [
    ['ขาย', 'หนึ่งแถวคือขนมหนึ่งอย่างในบิล บิลที่มีหลายอย่างจะมีหลายแถวติดกัน ใหม่สุดอยู่บนสุด'],
    ['ซื้อ', 'หนึ่งแถวคือของหนึ่งรายการที่ซื้อเข้าร้าน ใหม่สุดอยู่บนสุด'],
    ['เมนู', 'รายชื่อขนม ราคา และต้นทุนที่หน้าเว็บใช้'],
    [SUMMARY, 'ยอดขาย ยอดซื้อ และกำไรของแต่ละเดือน คำนวณเองจากแท็บขายและซื้อ'],
    ['แก้ข้อมูล', 'แก้ตัวเลขหรือข้อความในช่องได้เลย หน้าเว็บจะเปลี่ยนตามภายในประมาณ 1 นาที'],
    ['เพิ่มแถว', 'พิมพ์ต่อท้ายแถวสุดท้ายได้ ระบบเติมรหัสให้เอง จัดเรียงใหม่ได้ที่เมนู 🍰 Bakery > จัดเรียงและอัปเดตสรุป'],
    ['ข้อควรระวัง', 'อย่าเปลี่ยนชื่อแท็บ หัวตาราง หรือสลับคอลัมน์ และอย่าแก้คอลัมน์ที่ซ่อนไว้ด้านขวา หน้าเว็บใช้อ่านข้อมูล'],
  ];
  g.getRange(2, 1, guide.length, 2).setValues(guide).setWrap(true).setVerticalAlignment('top');
  g.getRange(2, 1, guide.length, 1).setFontWeight('bold');
  SpreadsheetApp.flush();
  // เทียบทุกรายการก่อนเปลี่ยนไปใช้ของใหม่ ถ้าไม่ตรงแม้แต่รายการเดียวจะยังใช้ของเดิม
  const flat = d => JSON.stringify([d.products.map(p => [p.id, p.name, p.cat, p.art, num_(p.price), num_(p.cost), p.photo || '', num_(p.at)]), d.tx.map(t => [t.id, t.type, t.date, num_(t.total), String(t.note || '').trim(), num_(t.at), t.type === 'sale' ? [num_(t.discount), t.items.map(x => [x.pid || '', x.name, x.cat, x.art, num_(x.price), num_(x.qty)])] : [t.cat, t.name, String(t.qty || '')]])].map(a => a.sort((x, y) => x[0] < y[0] ? -1 : 1)));
  if (flat(was) !== flat(read_())) throw new Error('ข้อมูลหลังย้ายไม่ตรงกับของเดิม');
  sheet_('photos').hideSheet();
  sheet_('products').setName('backup_products').hideSheet();
  sheet_('tx').setName('backup_tx').hideSheet();
  ss.setActiveSheet(sheet_(TABS.sale.name));
}

// ---------- รูป (แบ่งเก็บหลายช่องเพราะหนึ่งช่องเก็บได้จำกัด) ----------
function photo_(id) {
  const s = sheet_('photos'), n = s.getLastRow() - 1, r = validId_(id) && n > 0 && s.getRange(2, 1, n, 1).getValues().findIndex(v => String(v[0]) === id) + 2;
  if (!r || r < 2) return { error: 'missing' };
  const v = s.getRange(r, 1, 1, s.getLastColumn()).getValues()[0];
  return { type: v[1], base64: v.slice(2).filter(String).map(c => c.slice(2)).join('') };
}
function addPhoto_(type, b64) {
  if (type !== 'image/jpeg' || typeof b64 !== 'string' || b64.length > 1500000 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) return { error: 'invalid' };
  const s = sheet_('photos'), id = Utilities.getUuid().replace(/-/g, ''), line = [id, type];
  for (let i = 0; i < b64.length; i += CHUNK) line.push('b:' + b64.slice(i, i + CHUNK));
  if (line.length > s.getMaxColumns()) s.insertColumnsAfter(s.getMaxColumns(), line.length - s.getMaxColumns());
  const r = s.getLastRow() + 1;
  if (r > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), 10);
  s.getRange(r, 1, 1, line.length).setNumberFormat('@').setValues([line]);
  return { id: id };
}

function locked_(f) {
  const l = LockService.getScriptLock();
  l.waitLock(20000);
  try { const out = f(); SpreadsheetApp.flush(); return out; } finally { l.releaseLock(); }
}
const reply_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
