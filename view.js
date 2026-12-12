(function () {
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const fa = v => String(v).replace(/\d/g, d => FA[d]);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = document.getElementById('view');
  let data = null, tab = 'rank', group = 'A', me = '';
  try { me = localStorage.getItem('padelView.me') || ''; } catch (e) { /* ignore */ }

  const nameHtml = n => `<span class="nm ${me && n === me ? 'me' : ''}">${esc(n)}</span>`;
  function pl(n, i, m) {
    const side = m.sided ? (i === 0 ? '<span class="side drive">راست</span>' : '<span class="side reves">چپ</span>') : '';
    return `<div class="pl ${n === 'جوکر' ? 'joker' : ''}">${nameHtml(n)}${side}</div>`;
  }
  function match(m) {
    const done = m.s1 != null && m.s2 != null;
    const cls = done ? (m.s1 > m.s2 ? 'win1' : m.s2 > m.s1 ? 'win2' : '') : '';
    const sc = done ? `<span class="res">${fa(m.s1)}</span><span>:</span><span class="res">${fa(m.s2)}</span>` : '<span class="res na">هنوز بازی نشده</span>';
    return `<div class="match ${cls}"><div class="court">زمین<b>${fa(m.court)}</b></div>
      <div class="team t1">${m.t1.map((n, i) => pl(n, i, m)).join('')}</div>
      <div class="score">${sc}</div>
      <div class="team t2">${m.t2.map((n, i) => pl(n, i, m)).join('')}</div></div>`;
  }
  function rounds(ms, key, title) {
    const g = {};
    ms.forEach(m => { const k = key(m); (g[k] = g[k] || []).push(m); });
    return Object.values(g).map(list => {
      const done = list.every(m => m.s1 != null);
      const rest = list[0].rest && list[0].rest.length ? `<span class="rest">استراحت: ${list[0].rest.map(nameHtml).join('، ')}</span>` : '';
      return `<section class="round ${done ? 'done' : ''}"><div class="round-h"><b>${title(list[0])}</b>${rest}</div>${list.map(match).join('')}</section>`;
    }).join('');
  }
  const byRound = ms => rounds(ms, m => (m.block || '') + '-' + (m.part || '') + '-' + m.round,
    m => (m.block ? `بلوک ${fa(m.block)} · ` : '') + `دور ${fa(m.round)}`);

  function viewRank() {
    const r = data.ranking[group] || [];
    if (!r.length) return '<div class="card muted">هنوز رتبه‌بندی منتشر نشده است.</div>';
    return `<h2>رتبه‌بندی گروه ${group}</h2>
      <p class="lead">بر اساس نتیجه‌ی بازی‌ها و ارزیابی مربی در روز ۱ تا ۴. چهار نفر اول برای روز ۵ در گروه A می‌مانند.</p>
      <div class="card"><ol class="rank-list">${r.map((x, i) => {
        const n = typeof x === 'string' ? x : x.name;
        const sc = typeof x === 'object' && x.score != null ? `<span class="pts">${fa(x.score)}</span>` : '';
        const dd = typeof x === 'object' && x.days ? `<span class="dd">${x.days.map((v, k) => v == null ? '' : `ر${fa(k + 1)}: ${fa(v)}`).filter(Boolean).join(' · ')}</span>` : '';
        return `<li class="${i < 4 ? 'safe' : ''} ${i === 3 ? 'cut' : ''}"><span class="n">${fa(i + 1)}</span><span class="who">${nameHtml(n)}${dd}</span>${sc}</li>`;
      }).join('')}</ol>${typeof r[0] === 'object' ? '<p class="small muted" style="margin:8px 0 0">امتیاز از ۱۰۰؛ میانگین روزها. ر۱ یعنی روز ۱.</p>' : ''}</div>`;
  }
  function viewDay(d) {
    const ms = (data.days[group] || {})[d] || [];
    if (!ms.length) return '<div class="card muted">برنامه‌ی این روز هنوز منتشر نشده است.</div>';
    const titles = { 1: 'آمریکانو', 2: 'آمریکانو (سایدهای برعکس)', 3: 'مکزیکانو', 4: 'جفت‌های ثابت' };
    return `<h2>روز ${fa(d)} · ${titles[d]} · گروه ${group}</h2>${d === 3 ? '<p class="lead">دورهای روز ۳ بعد از هر دور بر اساس نتیجه‌ها چیده می‌شوند.</p>' : ''}${byRound(ms)}`;
  }
  function viewDay5() {
    const d = data.day5;
    if (!d) return '<div class="card muted">برنامه‌ی روز ۵ هنوز منتشر نشده است.</div>';
    const ol = (ns) => `<ol>${ns.map(n => `<li>${nameHtml(n)}${d.up.includes(n) ? ' <span class="up">▲</span>' : ''}${d.down.includes(n) ? ' <span class="down">▼</span>' : ''}</li>`).join('')}</ol>`;
    return `<h2>روز ۵ · مسابقه‌ی جابه‌جایی</h2>
      <p class="lead">رتبه‌ی ۵ به بعد گروه A و ۴ نفر اول گروه B رقابت می‌کنند. ۴ نفر اول این جمع در گروه A قرار می‌گیرند. در تساوی، بازیکن A جایش را حفظ می‌کند.</p>
      ${d.done ? `<div class="verdict"><div class="card"><b>گروه A جدید</b>${ol(d.newA)}</div><div class="card"><b>گروه B جدید</b>${ol(d.newB)}</div></div>` : '<div class="note">نتیجه‌ی نهایی بعد از پایان همه‌ی بازی‌های جابه‌جایی اعلام می‌شود.</div>'}
      <h3>زمین ۱ و ۲ · گروه مقابل گروه</h3>${byRound(d.cross.filter(m => m.part === 1))}
      <h3>زمین ۱ و ۲ · جفت‌های مختلط</h3>${byRound(d.cross.filter(m => m.part === 2))}
      <h3>زمین ۳</h3>${byRound(d.top)}
      ${d.low.length ? `<h3>زمین ۴</h3>${byRound(d.low)}` : ''}`;
  }
  function render() {
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('#groupbar button').forEach(b => b.classList.toggle('on', b.dataset.group === group));
    document.getElementById('groupbar').classList.toggle('hidden', tab === '5');
    const all = Object.values(data.groups).flat().sort((a, b) => a.localeCompare(b, 'fa'));
    const picker = `<select class="find" id="me"><option value="">اسم خودت را انتخاب کن تا در جدول‌ها پررنگ شود</option>${all.map(n => `<option ${n === me ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    const body = tab === 'rank' ? viewRank() : tab === '5' ? viewDay5() : viewDay(+tab);
    view.innerHTML = picker + body;
  }
  document.getElementById('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; render(); } });
  document.getElementById('groupbar').addEventListener('click', e => { const b = e.target.closest('[data-group]'); if (b) { group = b.dataset.group; render(); } });
  view.addEventListener('change', e => {
    if (e.target.id !== 'me') return;
    me = e.target.value;
    try { localStorage.setItem('padelView.me', me); } catch (err) { /* ignore */ }
    for (const g of ['A', 'B']) if ((data.groups[g] || []).includes(me)) group = g;
    render();
  });

  fetch('data.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => {
      data = d;
      const dt = new Date(d.generatedAt);
      document.getElementById('upd').textContent = 'به‌روزرسانی: ' + dt.toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' });
      if (me) for (const g of ['A', 'B']) if ((d.groups[g] || []).includes(me)) group = g;
      render();
    })
    .catch(() => { view.innerHTML = '<div class="warn">هنوز اطلاعاتی منتشر نشده است.</div>'; });
})();
