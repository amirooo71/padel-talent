/* Shared storage for several admins: encrypted state on a `data` branch of the GitHub repo,
   public snapshot (data.json) for players on `main`. */
(function (root) {
  const OWNER = 'amirooo71', REPO = 'padel-talent', DATA_BRANCH = 'data', MAIN = 'main';
  const STATE_FILE = 'state.enc.json', PUBLIC_FILE = 'data.json';
  const CFG_KEY = 'padelTalent.sync';
  const PUBLISH_EVERY_MS = 6 * 60 * 1000;   // keeps GitHub Pages under ~10 builds/hour
  const PULL_EVERY_MS = 30 * 1000;

  // ---------- timestamps & merge (pure, testable) ----------
  function paths(s) {
    const out = ['groups', 'settings', 'day5', 'day4.A', 'day4.B', 'absence', 'withdrawn'];
    Object.keys(s.results || {}).forEach(k => out.push('results.' + k));
    Object.keys(s.frozen || {}).forEach(k => out.push('frozen.' + k));
    return out;
  }
  function getP(s, p) {
    const i = p.indexOf('.');
    if (i < 0) return s[p];
    const a = p.slice(0, i), b = p.slice(i + 1);
    return s[a] ? s[a][b] : undefined;
  }
  function setP(s, p, v) {
    const i = p.indexOf('.');
    if (i < 0) { if (v === undefined) delete s[p]; else s[p] = v; return; }
    const a = p.slice(0, i), b = p.slice(i + 1);
    s[a] = s[a] || {};
    if (v === undefined) delete s[a][b]; else s[a][b] = v;
  }
  const js = v => JSON.stringify(v === undefined ? null : v);
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));

  // snapshot: path -> json string
  function snapshot(s) { const m = {}; paths(s).forEach(p => { m[p] = js(getP(s, p)); }); return m; }

  // stamp paths that changed since `prev` snapshot
  function stamp(s, prev, now) {
    s._ts = s._ts || {};
    const cur = snapshot(s);
    const all = new Set([...Object.keys(prev), ...Object.keys(cur)]);
    for (const p of all) {
      if (prev[p] === cur[p]) continue;
      s._ts[p] = cur[p] === undefined ? { t: now, del: true } : { t: now };
    }
    return cur;
  }

  function merge(local, remote) {
    const out = clone(local);
    out._ts = Object.assign({}, local._ts || {});
    const rts = remote._ts || {};
    const all = new Set([...paths(local), ...paths(remote), ...Object.keys(out._ts), ...Object.keys(rts)]);
    for (const p of all) {
      const lt = (out._ts[p] || {}).t || 0, rt = (rts[p] || {}).t || 0;
      if (rt > lt) {
        setP(out, p, rts[p].del ? undefined : clone(getP(remote, p)));
        out._ts[p] = rts[p];
      } else if (rt === 0 && lt === 0 && getP(out, p) === undefined && getP(remote, p) !== undefined) {
        setP(out, p, clone(getP(remote, p)));   // unstamped remote data we don't have
      }
    }
    if (remote.meta) out.meta = Object.assign({}, out.meta, remote.meta);
    return out;
  }

  // ---------- encoding & crypto ----------
  const enc = new TextEncoder(), dec = new TextDecoder();
  function b64(bytes) { let s = ''; const a = new Uint8Array(bytes); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(str) { const s = atob(str.replace(/\s/g, '')); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  async function keyFrom(pass, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encrypt(obj, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await keyFrom(pass, salt);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
    return { v: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  }
  async function decrypt(box, pass) {
    const key = await keyFrom(pass, unb64(box.salt));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct));
    return JSON.parse(dec.decode(pt));
  }

  const api = { paths, snapshot, stamp, merge, encrypt, decrypt };
  if (typeof module !== 'undefined') { module.exports = api; return; }

  // ---------- GitHub API ----------
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { cfg = {}; }
  const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } };

  async function gh(path, opts = {}) {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}${path}`, {
      ...opts,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }
    });
    if (r.status === 404) return null;
    if (!r.ok) { const e = new Error('GitHub ' + r.status); e.status = r.status; throw e; }
    return r.status === 204 ? {} : r.json();
  }
  async function getFile(name, branch) {
    const f = await gh(`/contents/${name}?ref=${branch}&t=${Date.now()}`);
    if (!f) return null;
    return { sha: f.sha, text: dec.decode(unb64(f.content)) };
  }
  async function putFile(name, branch, text, sha, message) {
    return gh(`/contents/${name}`, { method: 'PUT', body: JSON.stringify({ message, branch, content: b64(enc.encode(text)), ...(sha ? { sha } : {}) }) });
  }
  async function ensureBranch() {
    if (await gh(`/branches/${DATA_BRANCH}`)) return;
    const main = await gh(`/git/ref/heads/${MAIN}`);
    await gh('/git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + DATA_BRANCH, sha: main.object.sha }) });
  }

  // ---------- sync loop ----------
  let prevSnap = null, joinFresh = false, overwrite = false, busy = false, again = false, timer = null, status = { kind: 'off', text: '' };
  let pubTimer = null;
  const listeners = [];
  function setStatus(kind, text) { status = { kind, text }; listeners.forEach(f => f(status)); }
  const configured = () => !!(cfg.token && cfg.pass);

  function changed() {
    const App = root.App; if (!App) return;
    const s = App.state;
    prevSnap = stamp(s, prevSnap || snapshot(s), Date.now());
    App.persist();
    if (!configured()) return;
    setStatus('pending', 'ذخیره روی همین دستگاه؛ در انتظار ارسال…');
    clearTimeout(timer); timer = setTimeout(() => sync(), 3000);
  }

  async function sync(opts = {}) {
    if (!configured()) { setStatus('off', 'همگام‌سازی خاموش است'); return; }
    if (busy) { again = true; return; }
    busy = true;
    try {
      setStatus('busy', 'در حال همگام‌سازی…');
      await ensureBranch();
      for (let attempt = 0; attempt < 3; attempt++) {
        const App = root.App;
        const file = await getFile(STATE_FILE, DATA_BRANCH);
        let remote = null;
        if (file) {
          try { remote = await decrypt(JSON.parse(file.text), cfg.pass); }
          catch (e) { setStatus('error', 'رمز تیم اشتباه است؛ چیزی ارسال نشد'); return; }
        }
        const local = App.state;
        let merged;
        if (overwrite) {   // this device's data replaces what is on the server
          merged = clone(local);
          const now = Date.now();
          merged._ts = {};
          paths(merged).forEach(p => { merged._ts[p] = { t: now }; });
          if (remote) {   // remove what only the server had
            const keep = new Set(paths(merged));
            paths(remote).forEach(p => { if (!keep.has(p)) merged._ts[p] = { t: now, del: true }; });
            merged.meta = Object.assign({}, remote.meta, { publishedKey: null });
          }
        } else merged = remote ? (joinFresh ? clone(remote) : merge(local, remote)) : clone(local);
        joinFresh = false; overwrite = false;
        merged.meta = merged.meta || {};
        const due = opts.publish || !merged.meta.publishedAt || Date.now() - merged.meta.publishedAt > PUBLISH_EVERY_MS;
        const pub = JSON.stringify(App.buildPublic(merged));
        const pubKey = pub.replace(/"generatedAt":"[^"]*",?/, '');
        const pubChanged = pubKey !== merged.meta.publishedKey;
        if (due && pubChanged) { merged.meta.publishedAt = Date.now(); merged.meta.publishedKey = pubKey; }
        const needPush = !remote || JSON.stringify(merged) !== JSON.stringify(remote);
        if (needPush) {
          try { await putFile(STATE_FILE, DATA_BRANCH, JSON.stringify(await encrypt(merged, cfg.pass)), file && file.sha, 'به‌روزرسانی نتایج'); }
          catch (e) { if (e.status === 409 || e.status === 422) continue; throw e; }
        }
        if (due && pubChanged) {
          const pf = await getFile(PUBLIC_FILE, MAIN);
          await putFile(PUBLIC_FILE, MAIN, pub, pf && pf.sha, 'انتشار برای بازیکنان');
        }
        App.replaceState(merged);
        prevSnap = snapshot(merged);
        const when = merged.meta.publishedAt ? new Date(merged.meta.publishedAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : '—';
        clearTimeout(pubTimer);
        if (pubChanged && !due) {   // publish the waiting change automatically once the 6-minute window passes
          const wait = Math.max(5000, PUBLISH_EVERY_MS - (Date.now() - merged.meta.publishedAt) + 3000);
          pubTimer = setTimeout(() => sync(), wait);
        }
        setStatus('ok', `همگام ✓ · آخرین انتشار برای بازیکنان: ${when}${pubChanged && !due ? ' (تغییرات تازه تا چند دقیقه‌ی دیگر منتشر می‌شود)' : ''}`);
        return;
      }
      setStatus('error', 'تداخل با ادمین دیگر؛ دوباره تلاش می‌شود');
      again = true;
    } catch (e) {
      const t = e.status === 401 ? `کلید گیت‌هاب را گیت‌هاب نپذیرفت (${cfg.token.length} کاراکتر، شروع: ${cfg.token.slice(0, 15)}…). کلید را دوباره کامل کپی کنید یا کلید تازه بسازید.` : e.status === 403 ? 'کلید گیت‌هاب اجازه‌ی نوشتن ندارد' : 'اتصال برقرار نشد؛ تغییرات روی همین دستگاه ذخیره است';
      setStatus('error', t);
    } finally {
      busy = false;
      if (again) { again = false; setTimeout(() => sync(), 4000); }
    }
  }

  function configure(token, pass, opts = {}) {
    const clean = String(token || '').replace(/[^A-Za-z0-9_]/g, '');
    if (!/^(github_pat_|ghp_)/.test(clean) || clean.length < 40) {
      setStatus('error', `کلید ناقص است (${clean.length} کاراکتر). کلید کامل با github_pat_ شروع می‌شود و حدود ۹۳ کاراکتر است؛ دوباره کامل کپی کنید.`);
      return Promise.resolve();
    }
    const wasConfigured = configured();
    cfg = { token: clean, pass: pass || '' };
    saveCfg();
    if (opts.overwrite) overwrite = true;
    else if (!wasConfigured) joinFresh = true;   // a new device takes the shared data as is
    return sync({ publish: true });
  }
  // replace the server copy with this device's data, using the saved keys
  function pushOverwrite() { if (!configured()) return Promise.resolve(false); overwrite = true; return sync({ publish: true }).then(() => true); }
  function disconnect() { cfg = {}; saveCfg(); setStatus('off', 'همگام‌سازی خاموش است'); }

  root.Sync = Object.assign(api, {
    changed, sync, configure, disconnect, pushOverwrite,
    configured, onStatus: f => { listeners.push(f); f(status); },
    init() {
      const App = root.App;
      prevSnap = snapshot(App.state);
      if (configured()) sync(); else setStatus('off', 'همگام‌سازی خاموش است');
      setInterval(() => { if (!document.hidden && configured()) sync(); }, PULL_EVERY_MS);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && configured()) sync(); });
    }
  });
  Object.defineProperty(root.Sync, 'status', { get: () => status });
})(typeof window !== 'undefined' ? window : globalThis);
