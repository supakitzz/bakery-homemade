// ที่เก็บข้อมูล: คุยกับ Google Sheet ของร้านผ่าน Apps Script (apps-script/Code.gs)
const Store = (() => {
  const TOKEN = 'bk_token', CACHE = 'bk_cache', PHOTOS = 'bk-photos', POLL = 60000;
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  let token = get(TOKEN), data = { rev: '', products: [], tx: [] }, fresh = false, writes = 0, polling = false, asking = null;
  const subs = [], urls = {};

  // ส่งเป็น text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ตอบไม่ได้
  async function call(action, body = {}) {
    let r;
    try {
      const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token, ...body }), signal: AbortSignal.timeout(45000) });
      r = await res.json();
    } catch { throw { code: 'network' }; }
    if (r.error === 'auth') { forget(); signIn().then(poll); }
    if (r.error) throw { code: r.error };
    return r;
  }

  // ---------- เข้าสู่ระบบ ----------
  const LOGIN = { password: 'รหัสผ่านไม่ถูกต้องค่ะ', locked: 'ใส่รหัสผิดหลายครั้ง รอ 10 นาทีแล้วลองใหม่นะคะ', no_password: 'ยังไม่ได้ตั้งรหัสผ่าน เปิด Google Sheet แล้วเลือกเมนู 🍰 Bakery ก่อนนะคะ' };
  function signIn() {
    if (token) return Promise.resolve();
    return asking ??= new Promise(done => {
      const d = document.getElementById('login'), f = document.getElementById('loginF'), p = document.getElementById('loginP'), e = document.getElementById('loginE'), b = document.getElementById('loginB');
      d.oncancel = ev => ev.preventDefault();
      d.onclose = () => { if (!token) d.showModal(); };
      f.onsubmit = async ev => {
        ev.preventDefault(); if (b.disabled) return;
        b.disabled = true; b.textContent = 'กำลังเข้าสู่ระบบ'; e.textContent = '';
        try { token = (await call('login', { password: p.value })).token; put(TOKEN, token); p.value = ''; asking = null; d.close(); done(); }
        catch (x) { e.textContent = LOGIN[x.code] || 'เชื่อมต่อไม่ได้ ลองใหม่อีกครั้งนะคะ'; }
        finally { b.disabled = false; b.textContent = 'เข้าสู่ระบบ'; }
      };
      if (!d.open) d.showModal();
      p.focus();
    });
  }
  function forget() { token = null; put(TOKEN, null); put(CACHE, null); }
  async function signOut() {
    try { await call('logout'); } catch {}
    forget(); try { sessionStorage.clear(); await caches.delete(PHOTOS); } catch {}
    location.reload();
  }

  // ---------- อ่านและเขียน ----------
  const emit = () => subs.forEach(f => f());
  const save = () => put(CACHE, JSON.stringify(data));
  async function poll() {
    if (polling || !token) return;
    polling = true; const w = writes;
    try {
      const r = await call('load', { rev: data.rev });
      if (w === writes) { const changed = !!r.products; if (changed) { data = r; save(); } if (changed || !fresh) { fresh = true; emit(); } }
    } catch {} finally { polling = false; }
    if (!fresh && token) setTimeout(poll, 5000);
  }
  let started = false;
  function begin() {
    if (started) return; started = true;
    try { const c = JSON.parse(get(CACHE)); if (c?.tx) data = c; } catch {}
    poll(); setInterval(() => document.hidden || poll(), POLL);
    document.addEventListener('visibilitychange', () => document.hidden || poll()); addEventListener('online', poll);
  }
  async function write(col, id, value) {
    writes++;
    try { await call(value ? 'put' : 'del', { col, id, data: value }); } finally { writes++; }
    const rest = data[col].filter(x => x.id !== id);
    data = { ...data, rev: '', [col]: value ? [...rest, { ...value, id }] : rest }; save(); emit();
  }
  const OPS = { '>=': (a, b) => a >= b, '<=': (a, b) => a <= b };
  const collection = col => {
    const query = tests => ({
      where: (k, op, v) => query([...tests, x => OPS[op](x[k], v)]),
      onSnapshot(next) {
        const f = () => next({ docs: data[col].filter(x => tests.every(t => t(x))).map(({ id, ...x }) => ({ id, data: () => x })), metadata: { fromCache: !fresh } });
        subs.push(f); begin(); f();
      },
    });
    return { ...query([]), doc: id => ({ set: v => write(col, id, v), delete: () => write(col, id, null) }) };
  };

  // ---------- รูป ----------
  // คืน URL ถ้ามีรูปแล้ว ไม่อย่างนั้นโหลดเบื้องหลังแล้วเรียก done
  function photo(id, done) {
    if (id in urls || !token) return urls[id] || '';
    urls[id] = '';
    (async () => {
      const key = './photo/' + encodeURIComponent(id), box = await caches.open(PHOTOS).catch(() => null);
      let blob = await (await box?.match(key))?.blob();
      if (!blob) {
        const r = await call('photo', { id });
        blob = new Blob([Uint8Array.from(atob(r.base64), c => c.charCodeAt(0))], { type: 'image/jpeg' });
        await box?.put(key, new Response(blob)).catch(() => {});
      }
      urls[id] = URL.createObjectURL(blob); done();
    })().catch(e => { if (e?.code !== 'missing') setTimeout(() => { delete urls[id]; done(); }, 30000); });
    return '';
  }
  async function addPhoto(file) {
    const url = await new Promise((y, n) => { const r = new FileReader(); r.onload = () => y(r.result); r.onerror = n; r.readAsDataURL(file); });
    return (await call('addPhoto', { type: file.type, base64: url.slice(url.indexOf(',') + 1) })).id;
  }
  function saveFile(name, text) {
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
  }
  return { ready: !!API_URL, signIn, signOut, collection, photo, addPhoto, save: saveFile };
})();
