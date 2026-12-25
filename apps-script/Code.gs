/**
 * Bakery Homemade: สมุดบันทึกของร้าน เก็บใน Google Sheet ไฟล์นี้
 * หน้าเว็บคุยกับสคริปต์นี้ผ่าน doPost ทุกคำขอต้องมีรหัสเข้าใช้ที่ได้จากการใส่รหัสผ่าน
 * แต่ละแถวเก็บข้อมูลจริงไว้ในคอลัมน์ data (JSON) คอลัมน์อื่นมีไว้ให้คนอ่าน
 * @OnlyCurrentDoc
 */
const TABS = {
  products: ['id', 'name', 'cat', 'price', 'cost', 'data'],
  tx: ['id', 'date', 'type', 'summary', 'total', 'note', 'data'],
};
const CHUNK = 30000;
const MAX_FAILS = 10, LOCK_SECONDS = 600, MAX_DEVICES = 20;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🍰 Bakery').addItem('ตั้งรหัสผ่านหน้าเว็บ', 'setPassword').addItem('ออกจากระบบทุกเครื่อง', 'signOutAll').addToUi();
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

function doGet() { return reply_({ ok: true, app: 'bakery-homemade' }); }

function doPost(e) {
  let out;
  try { out = handle_(JSON.parse(e.postData.contents)); }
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

function read_(col) {
  const s = sheet_(col), n = s.getLastRow() - 1;
  if (n < 1) return [];
  return s.getRange(2, TABS[col].length, n, 1).getValues().filter(r => r[0]).map(r => JSON.parse(r[0]));
}
function load_(rev) {
  const d = { products: read_('products'), tx: read_('tx') }, now = hash_(JSON.stringify(d));
  return now === rev ? { rev: now } : { rev: now, products: d.products, tx: d.tx };
}
function rowOf_(s, id) {
  const n = s.getLastRow() - 1;
  if (n < 1) return 0;
  const i = s.getRange(2, 1, n, 1).getValues().findIndex(r => String(r[0]) === id);
  return i < 0 ? 0 : i + 2;
}
function put_(col, id, data) {
  if (!Object.hasOwn(TABS, col) || !validId_(id) || !data || typeof data !== 'object' || Array.isArray(data)) return { error: 'invalid' };
  const v = Object.assign({}, data, { id: id }), json = JSON.stringify(v);
  if (json.length > 45000) return { error: 'invalid' };
  const s = sheet_(col), cells = Object.assign({}, v, { data: json, summary: v.type === 'sale' ? (v.items || []).map(i => i.name + ' × ' + i.qty).join(', ') : v.name });
  const line = TABS[col].map(k => k === 'price' || k === 'cost' || k === 'total' ? Number(cells[k]) || 0 : text_(cells[k]));
  const r = rowOf_(s, id) || s.getLastRow() + 1;
  if (r > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), 50);
  const range = s.getRange(r, 1, 1, line.length);
  range.setNumberFormats([TABS[col].map(k => k === 'price' || k === 'cost' || k === 'total' ? '#,##0.00' : '@')]);
  range.setValues([line]);
  return { ok: true };
}
function del_(col, id) {
  if (!Object.hasOwn(TABS, col) || !validId_(id)) return { error: 'invalid' };
  const s = sheet_(col), r = rowOf_(s, id);
  if (r) s.deleteRow(r);
  return { ok: true };
}
// ข้อความที่ขึ้นต้นเหมือนสูตรต้องไม่กลายเป็นสูตรในชีต
const text_ = v => { v = String(v == null ? '' : v); return /^[=+\-@']/.test(v) ? "'" + v : v; };

// ---------- รูป (แบ่งเก็บหลายช่องเพราะหนึ่งช่องเก็บได้จำกัด) ----------
function photo_(id) {
  const s = sheet_('photos'), r = validId_(id) && rowOf_(s, id);
  if (!r) return { error: 'missing' };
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
