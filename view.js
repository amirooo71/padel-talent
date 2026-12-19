(function () {
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const fa = v => String(v).replace(/\d/g, d => FA[d]);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = document.getElementById('view');
  let data = null, tab = 'about', group = 'A', me = '';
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
  function ruleLine(d) {
    const r = data && data.rules && data.rules[d];
    if (!r) return '';
    const t = r.mode === 'fixed' ? `هر بازی دقیقاً ${fa(r.n)} گیم` : `اولین تیمی که به ${fa(r.n)} گیم برسد`;
    return `<div class="note"><b>قانون بازی این روز:</b> ${t} · امتیاز طلایی در ۴۰–۴۰</div>`;
  }
  function viewDay(d) {
    const ms = (data.days[group] || {})[d] || [];
    if (!ms.length) return '<div class="card muted">برنامه‌ی این روز هنوز منتشر نشده است.</div>';
    const titles = { 1: 'آمریکانو', 2: 'آمریکانو (سایدهای برعکس)', 3: 'مکزیکانو', 4: 'جفت‌های ثابت' };
    return `<h2>روز ${fa(d)} · ${(data.dayTitles || {})[d] || titles[d]} · گروه ${group}</h2>${ruleLine(d)}${d === 3 ? '<p class="lead">دورهای روز ۳ بعد از هر دور بر اساس نتیجه‌ها چیده می‌شوند.</p>' : ''}${byRound(ms)}`;
  }
  function viewDay5() {
    const d = data.day5;
    if (!d) return '<div class="card muted">برنامه‌ی روز ۵ هنوز منتشر نشده است.</div>';
    const ol = (ns) => `<ol>${ns.map(n => `<li>${nameHtml(n)}${d.up.includes(n) ? ' <span class="up">▲</span>' : ''}${d.down.includes(n) ? ' <span class="down">▼</span>' : ''}</li>`).join('')}</ol>`;
    return `<h2>روز ۵ · مسابقه‌ی جابه‌جایی</h2>
      ${ruleLine(5)}
      <p class="lead">رتبه‌ی ۵ به بعد گروه A و ۴ نفر اول گروه B رقابت می‌کنند. ۴ نفر اول این جمع در گروه A قرار می‌گیرند. در تساوی، بازیکن A جایش را حفظ می‌کند.</p>
      ${d.done ? `<div class="verdict"><div class="card"><b>گروه A جدید</b>${ol(d.newA)}</div><div class="card"><b>گروه B جدید</b>${ol(d.newB)}</div></div>` : '<div class="note">نتیجه‌ی نهایی بعد از پایان همه‌ی بازی‌های جابه‌جایی اعلام می‌شود.</div>'}
      <h3>زمین ۱ و ۲ · گروه مقابل گروه</h3>${byRound(d.cross.filter(m => m.part === 1))}
      <h3>زمین ۱ و ۲ · جفت‌های مختلط</h3>${byRound(d.cross.filter(m => m.part === 2))}
      <h3>زمین ۳</h3>${byRound(d.top)}
      ${d.low.length ? `<h3>زمین ۴</h3>${byRound(d.low)}` : ''}`;
  }
  const ABOUT = `
    <h2>طرح استعدادیابی پدل چطور کار می‌کند؟</h2>
    <div class="card about">
      <h3>هدف</h3>
      <p>در ۵ روز (هر روز ۲ ساعت، ۲ زمین برای هر گروه) سه چیز مشخص می‌شود: <b>بهترین بازیکن‌های هر گروه</b>، <b>بهترین ترکیب‌های دونفره</b> و اینکه <b>هر بازیکن در ساید راست بهتر است یا چپ</b>.</p>
      <h3>عدالت برای همه</h3>
      <ul>
        <li>هم‌تیمی‌ها مدام عوض می‌شوند؛ هر کس تقریباً با همه یک بار هم‌تیمی می‌شود. پس شانسِ هم‌تیمی خوب یا ضعیف برای همه برابر است.</li>
        <li>امتیاز هر بازی برای هر دو نفر تیم ثبت می‌شود؛ پس در هر بازی، با هر هم‌تیمی، باید بهترین بازی‌تان را بکنید.</li>
        <li>اگر تعداد گروه فرد باشد، یک «جوکر» (کمک‌مربی هم‌سطح) جای خالی را پر می‌کند. هر کس حداکثر یک بار با جوکر هم‌تیمی می‌شود.</li>
      </ul>
      <h3>برنامه‌ی ۵ روز</h3>
      <ul>
        <li><b>روز ۱:</b> آمریکانو؛ بازی با هم‌تیمی‌های چرخشی. تعداد گیم هر بازی را مربی برای هر روز اعلام می‌کند (بالای برنامه‌ی همان روز نوشته شده) و در ۴۰–۴۰ امتیاز طلایی است.</li>
        <li><b>روز ۲:</b> همان برنامه‌ی روز ۱ با سایدهای برعکس؛ تا هر کس در هر دو ساید دیده شود.</li>
        <li><b>روز ۳:</b> مکزیکانو؛ هر دور بر اساس رتبه‌ی همان لحظه چیده می‌شود تا با حریف هم‌سطح بازی کنید. بازی در زمین ۱ (زمین قوی‌ترها) یک امتیاز اضافه دارد.</li>
        <li><b>روز ۴:</b> جفت‌های ثابت؛ یک بار با هماهنگ‌ترین ترکیب‌ها و یک بار با جفت‌های متعادل (قوی‌تر کنار ضعیف‌تر).</li>
        <li><b>روز ۵:</b> مسابقه‌ی جابه‌جایی بین دو گروه (پایین را ببینید).</li>
      </ul>
      <h3>رتبه چطور حساب می‌شود؟</h3>
      <ul>
        <li>بعد از هر بازی دو چیز ثبت می‌شود: <b>تفاضل گیم</b> (مثلاً برد ۶ بر ۴ یعنی ۲+ برای هر دو نفر تیم) و <b>ارزیابی مربی</b> از بازی خودِ شما (۱ تا ۵).</li>
        <li>ارزیابی مربی به نتیجه نگاه نمی‌کند: اگر کنار هم‌تیمی ضعیف‌تر خوب بازی کنید و ببازید، نمره‌ی خوب می‌گیرید. مربی به تکنیک، تصمیم‌گیری، بازی در ساید، جابه‌جایی و رفتار تیمی توجه می‌کند.</li>
        <li>امتیاز هر روز از ۱۰۰ است: نیمی از نتیجه‌ی بازی‌ها و نیمی از ارزیابی مربی. امتیاز کل، میانگین روز ۱ تا ۴ است.</li>
        <li>برای عادلانه بودن، میانگین هر بازی حساب می‌شود؛ کسی که استراحت بیشتری داشته ضرر نمی‌کند.</li>
      </ul>
      <h3>روز ۵: مسابقه‌ی جابه‌جایی</h3>
      <ul>
        <li>۴ نفر اول هر گروه بعد از روز ۴ مشخص می‌شوند.</li>
        <li>رتبه‌ی ۵ به بعد گروه A با ۴ نفر اول گروه B مسابقه می‌دهند: اول جفت‌های A مقابل جفت‌های B، بعد با جفت‌های مختلط (هر بازیکن B یک بار با هر بازیکن A هم‌تیمی می‌شود).</li>
        <li><b>۴ نفر اولِ این مسابقه در گروه A قرار می‌گیرند</b> و بقیه در گروه B. یعنی هر بازیکن B که بالاتر از یک بازیکن A تمام کند، جای او را می‌گیرد.</li>
        <li>در تساوی، بازیکن گروه A جایش را حفظ می‌کند.</li>
        <li>هم‌زمان، ۴ نفر اول گروه A با هم‌تیمی چرخشی رتبه‌ی نهایی ۱ تا ۴ را مشخص می‌کنند.</li>
      </ul>
      <h3>این صفحه</h3>
      <p>برنامه‌ی دورها، زمین و ساید هر نفر، نتیجه‌ی بازی‌ها و رتبه‌ها اینجا منتشر می‌شود و هر چند دقیقه به‌روز می‌شود. اسم خودتان را از فهرست بالای صفحه انتخاب کنید تا همه‌جا پررنگ شود.</p>
    </div>`;

  function viewAbout() { return ABOUT; }
  function viewPlayers() {
    const groups = data ? data.groups : {};
    const col = g => {
      const ns = groups[g] || [];
      return `<div class="card"><h3 style="margin-top:0">گروه ${g} <span class="small muted">(${fa(ns.length)} نفر)</span></h3>
        ${ns.length ? `<ul class="roster">${ns.map(n => `<li>${nameHtml(n)}</li>`).join('')}</ul>` : '<p class="muted">هنوز اعلام نشده است.</p>'}
        ${ns.length % 2 === 1 ? '<p class="small muted" style="margin:8px 0 0">تعداد فرد است؛ جوکر به این گروه اضافه می‌شود.</p>' : ''}</div>`;
    };
    return `<h2>بازیکنان</h2><p class="lead">ترتیب فهرست به معنی رتبه نیست؛ رتبه‌ها در بخش «رتبه‌بندی» اعلام می‌شود.</p><div class="verdict">${col('A')}${col('B')}</div>`;
  }

  function render() {
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('#groupbar button').forEach(b => b.classList.toggle('on', b.dataset.group === group));
    document.getElementById('groupbar').classList.toggle('hidden', ['5', 'about', 'players'].includes(tab));
    if (tab === 'about') { view.innerHTML = viewAbout(); return; }
    if (!data) { view.innerHTML = tab === 'players' ? viewPlayers() : '<div class="warn">هنوز اطلاعاتی منتشر نشده است.</div>'; return; }
    const all = Object.values(data.groups).flat().sort((a, b) => a.localeCompare(b, 'fa'));
    const picker = `<select class="find" id="me"><option value="">اسم خودت را انتخاب کن تا در جدول‌ها پررنگ شود</option>${all.map(n => `<option ${n === me ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    const body = tab === 'players' ? viewPlayers() : tab === 'rank' ? viewRank() : tab === '5' ? viewDay5() : viewDay(+tab);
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
    .catch(() => { render(); });
})();
