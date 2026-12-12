/* UI for the padel talent scouting app */
(function () {
  const E = window.Engine;
  const KEY = 'padelTalent.v1';
  let state = load();
  let tab = localStorage.getItem(KEY + '.tab') || 'help';
  let group = localStorage.getItem(KEY + '.group') || 'A';
  const view = document.getElementById('view');

  // ---------- persistence ----------
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return Object.assign(E.emptyState(), JSON.parse(raw));
    } catch (e) { /* ignore */ }
    return E.emptyState();
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function save() {
    if (window.Sync) window.Sync.changed(); else persist();
  }

  // ---------- helpers ----------
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const fa = v => String(v).replace(/\d/g, d => FA[d]).replace(/-/g, '−');
  const fmt = (v, d = 1) => v == null || !Number.isFinite(v) ? '—' : '\u2066' + fa((v > 0 ? '+' : '') + v.toFixed(d)) + '\u2069';
  const fmtScore = v => v == null ? '—' : fa(Math.round(v));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const name = id => esc(E.playerName(state, id));
  const uid = () => Math.random().toString(36).slice(2, 9);

  function setTab(t) {
    tab = t; localStorage.setItem(KEY + '.tab', t); render();
  }
  function setGroup(g) {
    group = g; localStorage.setItem(KEY + '.group', g); render();
  }

  document.getElementById('tabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab);
  });
  document.getElementById('groupbar').addEventListener('click', e => {
    const b = e.target.closest('button[data-group]'); if (b) setGroup(b.dataset.group);
  });

  // ---------- game rule per day ----------
  function rule(day) {
    const g = (state.settings.games || {})[day] || {};
    return { mode: g.mode || 'first', n: g.n || 4 };
  }
  function ruleText(day) {
    const r = rule(day);
    return r.mode === 'first' ? `اولین تیمی که به ${fa(r.n)} گیم برسد برنده است` : `هر بازی دقیقاً ${fa(r.n)} گیم انجام می‌شود (مثلاً ${fa(r.n)}–۰ یا ${fa(Math.ceil(r.n / 2))}–${fa(Math.floor(r.n / 2))})`;
  }
  function scoreOk(day, a, b) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return true;
    const r = rule(day);
    return r.mode === 'first' ? (Math.max(a, b) === r.n && Math.min(a, b) < r.n) : (a + b === r.n);
  }
  function ruleBox(day) {
    const r = rule(day);
    return `<div class="card rulebox row">
      <b>قانون بازی روز ${fa(day)}:</b>
      <select data-rule-mode="${day}" class="mini" style="height:30px;font-size:14px">
        <option value="first" ${r.mode === 'first' ? 'selected' : ''}>اولین تیم به</option>
        <option value="fixed" ${r.mode === 'fixed' ? 'selected' : ''}>تعداد ثابت</option>
      </select>
      <input type="number" min="1" max="9" value="${r.n}" data-rule-n="${day}" style="width:56px;height:30px;text-align:center;border:1px solid var(--line);border-radius:8px">
      <span>گیم</span>
      <span class="small muted">· ${ruleText(day)} · امتیاز طلایی در ۴۰–۴۰</span>
    </div>`;
  }
  view.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.ruleMode || t.dataset.ruleN) {
      const day = t.dataset.ruleMode || t.dataset.ruleN;
      state.settings.games = state.settings.games || {};
      const cur = rule(day);
      if (t.dataset.ruleMode) cur.mode = t.value;
      else { const v = parseInt(String(t.value).replace(/[۰-۹]/g, c => FA.indexOf(c)), 10); if (v >= 1 && v <= 9) cur.n = v; }
      state.settings.games[day] = cur;
      save(); const y = window.scrollY; render(); window.scrollTo(0, y);
    }
  });

  // ---------- match rendering ----------
  function plHtml(pid, idx, m) {
    const r = state.results[m.id] || {};
    const mk = r.marks && r.marks[pid];
    const sideTag = m.sided ? (idx === 0 ? '<span class="side drive">راست</span>' : '<span class="side reves">چپ</span>') : '';
    const standIn = (m.fill || []).includes(pid);
    const markSel = E.isJoker(pid) ? '' : (standIn ? '<span class="badge b-warn" title="از نیمکت استراحت جای غایب بازی می‌کند؛ نتیجه‌ی این بازی برایش حساب نمی‌شود ولی نمره‌ی مربی حساب می‌شود">جانشین</span>' : '') +
      `<select class="mark" data-mid="${m.id}" data-pid="${pid}" title="نمره‌ی مربی">
        <option value="">نمره</option>${[1, 2, 3, 4, 5].map(v => `<option value="${v}" title="${window.GUIDE.markLabels[v]}" ${mk === v ? 'selected' : ''}>${fa(v)}</option>`).join('')}
      </select>`;
    return `<div class="pl ${E.isJoker(pid) ? 'joker' : ''}"><span class="nm">${name(pid)}</span>${sideTag}${markSel}</div>`;
  }
  function matchHtml(m, courtLabel) {
    const r = state.results[m.id] || {};
    const done = E.isDone(state, m.id);
    const cls = done ? (r.s1 > r.s2 ? 'win1' : r.s2 > r.s1 ? 'win2' : '') : '';
    const bad = done && m.day && !scoreOk(m.day, r.s1, r.s2);
    return `<div class="match ${cls} ${bad ? 'badscore' : ''}" data-match="${m.id}">
      <div class="court">زمین<b>${fa(courtLabel || m.court)}</b></div>
      <div class="team t1">${m.t1.map((p, i) => plHtml(p, i, m)).join('')}</div>
      <div class="score">
        <input inputmode="numeric" type="number" min="0" max="99" data-mid="${m.id}" data-f="s1" value="${Number.isFinite(r.s1) ? r.s1 : ''}" aria-label="گیم تیم اول">
        <span>:</span>
        <input inputmode="numeric" type="number" min="0" max="99" data-mid="${m.id}" data-f="s2" value="${Number.isFinite(r.s2) ? r.s2 : ''}" aria-label="گیم تیم دوم">
      </div>
      <div class="team t2">${m.t2.map((p, i) => plHtml(p, i, m)).join('')}</div>
    </div>`;
  }
  function roundsHtml(matches, opts = {}) {
    const groups = {};
    matches.forEach(m => {
      const k = opts.keyFn ? opts.keyFn(m) : m.round;
      (groups[k] = groups[k] || []).push(m);
    });
    return Object.entries(groups).map(([k, ms]) => {
      const done = ms.every(m => E.isDone(state, m.id));
      const rest = ms[0].rest && ms[0].rest.length ? `<span class="rest">استراحت: ${ms[0].rest.map(name).join('، ')}</span>` : '';
      const title = opts.titleFn ? opts.titleFn(ms[0]) : `دور ${fa(ms[0].round)}`;
      return `<section class="round ${done ? 'done' : ''}">
        <div class="round-h"><b>${title} ${done ? '<span class="badge b-ok">ثبت شد</span>' : ''}</b>${rest}</div>
        ${ms.map(m => matchHtml(m, opts.courtFn ? opts.courtFn(m) : null)).join('')}
      </section>`;
    }).join('');
  }
  function progress(matches) {
    const d = matches.filter(m => E.isDone(state, m.id)).length;
    const pct = matches.length ? Math.round(d / matches.length * 100) : 0;
    return `<div class="small muted">${fa(d)} از ${fa(matches.length)} بازی ثبت شده</div><div class="progress"><i style="width:${pct}%"></i></div>`;
  }

  // input handling (no full re-render while typing)
  view.addEventListener('change', e => {
    const t = e.target;
    const mid = t.dataset.mid;
    if (!mid) return;
    const r = state.results[mid] || (state.results[mid] = { marks: {} });
    r.marks = r.marks || {};
    if (t.dataset.f) {
      const v = t.value === '' ? null : parseInt(t.value, 10);
      r[t.dataset.f] = Number.isFinite(v) ? v : null;
    } else if (t.dataset.pid) {
      const v = t.value === '' ? null : parseInt(t.value, 10);
      if (v == null) delete r.marks[t.dataset.pid]; else r.marks[t.dataset.pid] = v;
    }
    // freeze Mexicano rounds as soon as a result exists
    const m3 = mid.match(/^([AB])-d3-r(\d+)-/);
    if (m3) E.freezeRound(state, m3[1], parseInt(m3[2], 10));
    save();
    const card = t.closest('.match');
    if (card) {
      const done = E.isDone(state, mid);
      card.classList.toggle('win1', done && r.s1 > r.s2);
      card.classList.toggle('win2', done && r.s2 > r.s1);
      const dm = mid.match(/-d(\d)-/) || (/^[XTL]-/.test(mid) ? [0, '5'] : null);
      card.classList.toggle('badscore', !!(done && dm && !scoreOk(+dm[1], r.s1, r.s2)));
    }
    // re-render only when a round becomes complete (Mexicano next round, ranks, verdicts)
    const sec = t.closest('.round');
    if (sec) {
      const ids = [...sec.querySelectorAll('.match')].map(x => x.dataset.match);
      const allDone = ids.every(id => E.isDone(state, id));
      if (allDone !== sec.classList.contains('done')) { const y = window.scrollY; render(); window.scrollTo(0, y); }
    }
  });

  // ---------- views ----------
  function attRow(p, g) {
    const abs = (state.absence || {})[p.id] || [];
    const wd = (state.withdrawn || {})[p.id];
    const from = p.fromDay || 1;
    const chips = [1, 2, 3, 4, 5].map(d => {
      const off = d < from || (wd && d >= wd);
      const a = abs.includes(d);
      return `<button class="chip ${off ? 'off' : a ? 'abs' : ''}" ${off ? 'disabled' : ''} data-abs="${p.id}:${d}" title="${a ? 'غایب در روز ' + fa(d) + ' — برای حاضر کردن بزنید' : 'برای ثبت غیبت در روز ' + fa(d) + ' بزنید'}">${a ? 'غایب ' : ''}${fa(d)}</button>`;
    }).join('');
    const isOrig = !p.fromDay;
    const hasSub = isOrig && state.groups[g].players.find(x => x.id === p.id && x.sub);
    return `<div class="att"><span class="small muted">غیبت در روز:</span>${chips}
      <select class="mini" data-wd="${p.id}"><option value="">بازی می‌کند</option>${[1, 2, 3, 4, 5].filter(d => d >= from).map(d => `<option value="${d}" ${wd === d ? 'selected' : ''}>انصراف از روز ${fa(d)}</option>`).join('')}</select>
      ${isOrig && !hasSub ? `<button class="btn small light" data-subadd="${g}:${p.id}">جایگزین</button>` : ''}
    </div>`;
  }

  function sideSel(p, g) {
    const locked = Object.keys(state.results).some(k => k.startsWith(g + '-d1-') && E.isDone(state, k));
    const v = p.side === 'R' || p.side === 'L' ? p.side : '';
    const lbl = { '': 'هر دو', R: 'راست', L: 'چپ' };
    if (locked) return `<span class="badge ${v ? 'b-blue' : 'b-gray'}" title="بعد از ثبت اولین نتیجه‌ی روز ۱ قفل می‌شود">ساید: ${lbl[v]}</span>`;
    return `<select class="sidesel" data-side="${p.id}" title="ساید پیش‌فرض بازیکن">
      <option value="" ${v === '' ? 'selected' : ''}>ساید: هر دو</option>
      <option value="R" ${v === 'R' ? 'selected' : ''}>ساید: راست</option>
      <option value="L" ${v === 'L' ? 'selected' : ''}>ساید: چپ</option></select>`;
  }
  view.addEventListener('change', e => {
    const id = e.target.dataset.side;
    if (!id) return;
    const p = E.findPerson(state, id);
    if (!p) return;
    if (e.target.value) p.side = e.target.value; else delete p.side;
    save();
  });

  function viewPlayers() {
    const started = Object.keys(state.results).length > 0;
    const col = g => {
      const ps = state.groups[g].players;
      const n = ps.length;
      const st = n < 7 ? `<span class="badge b-bad">حداقل ۷ نفر</span>` : n > 10 ? `<span class="badge b-bad">حداکثر ۱۰ نفر</span>` :
        `<span class="badge b-ok">${fa(n)} نفر</span>${n % 2 ? ' <span class="badge b-blue">با جوکر</span>' : ''}`;
      return `<div class="card">
        <div class="row" style="justify-content:space-between"><h3 style="margin:0">گروه ${g}</h3>${st}</div>
        <p class="small muted" style="margin:4px 0 8px">ترتیب لیست = رتبه‌ی تخمینی شما (بهترین بالا). برنامه بر اساس همین ترتیب شماره‌گذاری می‌شود.</p>
        <ol class="plist">${ps.map((p, i) => `<li class="prow">
          <div class="row" style="width:100%;gap:8px;flex-wrap:nowrap">
            <span class="num">${fa(i + 1)}</span>
            <input value="${esc(p.name)}" data-rename="${p.id}">
            ${sideSel(p, g)}
            ${(state.absence || {})[p.id] ? `<span class="badge b-gray">غایب روز ${((state.absence || {})[p.id]).map(fa).join('، ')}</span>` : ''}
            ${started ? '' : `<button class="iconbtn" data-up="${g}:${i}" title="بالا">▲</button>
            <button class="iconbtn" data-down="${g}:${i}" title="پایین">▼</button>
            <button class="iconbtn" data-del="${g}:${i}" title="حذف">✕</button>`}
          </div>
          ${attRow(p, g)}
          ${p.sub ? `<div class="subrow"><span class="badge b-blue">جایگزین از روز ${fa(p.sub.fromDay)}</span>
              <input value="${esc(p.sub.name)}" data-rename="${p.sub.id}">
              ${sideSel(p.sub, g)}
              <button class="iconbtn" data-subdel="${g}:${i}" title="حذف جایگزین">✕</button></div>${attRow(p.sub, g)}` : ''}
        </li>`).join('')}</ol>
        ${started ? '' : `<form class="addrow" data-add="${g}">
          <input placeholder="نام بازیکن جدید" name="nm" autocomplete="off">
          <button class="btn" ${n >= 10 ? 'disabled' : ''}>افزودن</button>
        </form>`}
      </div>`;
    };
    const anyRes = Object.keys(state.results).length > 0;
    return `<h2>بازیکنان</h2>
      <p class="lead">هر گروه ۷ تا ۱۰ نفر. اگر تعداد فرد باشد، برنامه خودش «جوکر» (کمک‌مربی یا اسپارینگ هم‌سطح وسط گروه) اضافه می‌کند. امتیاز جوکر در رتبه‌بندی حساب نمی‌شود.</p>
      ${anyRes ? '<div class="note">برنامه شروع شده؛ ترتیب و تعداد قفل است. برای تغییر اسم کافی است همان‌جا بنویسید. برای کسی که یک روز نمی‌آید، در ردیف «غیبت در روز» روی شماره‌ی آن روز بزنید تا «غایب» شود؛ اسمش آن روز در جدول نمی‌آید و یک نفر از نیمکت استراحت (یا جوکر) جایش بازی می‌کند. برای کسی که دیگر نمی‌آید «انصراف از روز…» و اگر کسی جایش آمد «جایگزین» را بزنید.</div>' : '<div class="small muted" style="margin-bottom:8px">در ردیف «غیبت در روز» روی شماره‌ی هر روز بزنید تا آن روز «غایب» ثبت شود؛ دوباره بزنید تا برگردد.</div>'}
      <div class="grid2">${col('A')}${col('B')}</div>`;
  }

  view.addEventListener('submit', e => {
    const f = e.target.closest('form[data-add]');
    if (!f) return;
    e.preventDefault();
    const g = f.dataset.add;
    const nm = f.nm.value.trim();
    if (!nm || state.groups[g].players.length >= 10) return;
    state.groups[g].players.push({ id: g + uid(), name: nm });
    save(); render();
    const inp = view.querySelector(`form[data-add="${g}"] input`); if (inp) inp.focus();
  });
  view.addEventListener('input', e => {
    const id = e.target.dataset.rename;
    if (!id) return;
    const p = E.findPerson(state, id);
    if (p) p.name = e.target.value;
    save();
  });
  view.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const mv = (spec, delta) => {
      const [g, i] = spec.split(':'); const a = state.groups[g].players; const j = +i + delta;
      if (j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]]; save(); render();
    };
    if (b.dataset.abs) {
      const [pid, d] = b.dataset.abs.split(':'); const day = +d;
      state.absence = state.absence || {};
      const a = state.absence[pid] || [];
      state.absence[pid] = a.includes(day) ? a.filter(x => x !== day) : a.concat(day).sort();
      if (!state.absence[pid].length) delete state.absence[pid];
      save(); render(); return;
    }
    if (b.dataset.subadd) {
      const [g, pid] = b.dataset.subadd.split(':');
      const nm = (prompt('نام بازیکن جایگزین:') || '').trim(); if (!nm) return;
      const day = parseInt(String(prompt('از کدام روز بازی می‌کند؟ (۱ تا ۵)', '3') || '').replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)), 10);
      if (!(day >= 1 && day <= 5)) return;
      const p = state.groups[g].players.find(x => x.id === pid);
      p.sub = { id: g + uid(), name: nm, fromDay: day };
      state.withdrawn = state.withdrawn || {}; state.withdrawn[pid] = day;
      save(); render(); return;
    }
    if (b.dataset.subdel) {
      const [g, i] = b.dataset.subdel.split(':');
      const p = state.groups[g].players[+i];
      if (!confirm('جایگزین ' + p.sub.name + ' حذف شود؟')) return;
      if (state.withdrawn && state.withdrawn[p.id] === p.sub.fromDay) delete state.withdrawn[p.id];
      delete p.sub; save(); render(); return;
    }
    if (b.dataset.up) return mv(b.dataset.up, -1);
    if (b.dataset.down) return mv(b.dataset.down, 1);
    if (b.dataset.del) {
      const [g, i] = b.dataset.del.split(':');
      if (!confirm('این بازیکن حذف شود؟')) return;
      state.groups[g].players.splice(+i, 1); save(); render(); return;
    }
    if (b.dataset.act) actions[b.dataset.act](b);
  });

  function needGroup() {
    const info = E.groupInfo(state, group);
    if (!info.ok) return `<div class="warn">گروه ${group} باید ۷ تا ۱۰ بازیکن داشته باشد (الان ${fa(info.n)} نفر). از بخش «بازیکنان» اضافه کنید.</div>`;
    return '';
  }
  const jokerNote = () => E.groupInfo(state, group).joker || state.groups[group].players.length % 2
    ? '<div class="note">این گروه فرد است: «جوکر» جای خالی را پر می‌کند. امتیاز جوکر حساب نمی‌شود ولی هم‌تیمی‌اش امتیاز عادی می‌گیرد.</div>' : '';

  function viewAmericano(day) {
    const w = needGroup(); if (w) return w;
    const info = E.groupInfo(state, group);
    const ms = E.americano(state, group, day);
    const min = { 8: 13, 9: 11, 10: 10 }[info.tableN];
    setTimerDefault(min);
    return `<h2>روز ${fa(day)} · آمریکانو · گروه ${group}</h2>
      <p class="lead">هر بازیکن با همه (یا تقریباً همه) یک بار هم‌تیمی می‌شود. ${day === 1 ? 'هر کس تا جای ممکن در ساید پیش‌فرض خودش (تب بازیکنان) بازی می‌کند؛ اگر هر دو هم‌تیمی یک ساید داشته باشند، یکی در ساید دیگر می‌رود.' : 'همان جفت‌های روز ۱ با سایدهای برعکس، تا هر کس ساید دوم را هم تجربه کند.'}</p>${ruleBox(day)}
      ${info.n === 7 ? jokerNote() : ''}
      <div class="card">${progress(ms)}</div>
      ${roundsHtml(ms)}`;
  }

  function viewMexicano() {
    const w = needGroup(); if (w) return w;
    const info = E.groupInfo(state, group);
    const mx = E.mexicano(state, group);
    const min = { 8: 13, 9: 11, 10: 10 }[info.tableN];
    setTimerDefault(min);
    const standings = Object.entries(mx.pts).sort((a, b) => b[1] - a[1]);
    const finished = mx.rounds.length === mx.total && mx.rounds[mx.rounds.length - 1].matches.every(m => E.isDone(state, m.id));
    return `<h2>روز ۳ · مکزیکانو · گروه ${group}</h2>
      <p class="lead">هر دور بر اساس رتبه‌ی لحظه‌ای چیده می‌شود: زمین ۱ نفرات ۱+۴ مقابل ۲+۳، زمین ۲ نفرات ۵+۸ مقابل ۶+۷. بازی در زمین ۱ برای هر نفر ۱ امتیاز اضافه دارد. دور بعد وقتی نتیجه‌ی دور فعلی کامل شد ظاهر می‌شود. ساید هر نفر بر اساس ساید بهترش در روز ۱ و ۲ پیشنهاد شده.</p>
      ${info.n === 7 ? jokerNote() : ''}
      ${ruleBox(3)}
      <div class="grid2">
        <div class="card">${fa(Math.min(mx.rounds.length, mx.total))} از ${fa(mx.total)} دور ${finished ? '<span class="badge b-ok">تمام شد</span>' : ''}
          <div class="progress"><i style="width:${Math.round((finished ? mx.total : mx.rounds.length - 1) / mx.total * 100)}%"></i></div></div>
        <div class="card"><b>جدول لحظه‌ای روز ۳</b> <span class="small muted">(تفاضل گیم + امتیاز زمین ۱)</span><br>
          ${standings.map(([p, v], i) => `<span class="small">${fa(i + 1)}. ${name(p)} <b>${fmt(v, 0)}</b></span>`).join(' · ')}</div>
      </div>
      ${roundsHtml(mx.matches)}`;
  }

  function viewDay4() {
    const w = needGroup(); if (w) return w;
    const d4 = state.day4[group];
    if (!d4) {
      const sug = E.day4Suggest(state, group);
      draft4[group] = draft4[group] || sug;
      const ids = state.groups[group].players.map(p => p.id).concat(state.groups[group].players.length % 2 ? [E.jokerId(group)] : []);
      const opt = sel => ids.map(id => `<option value="${id}" ${id === sel ? 'selected' : ''}>${name(id)}</option>`).join('');
      const block = (bk, title, desc) => `<div class="card"><h3 style="margin-top:0">${title}</h3><p class="small muted">${desc}</p>
        <div class="pairs-edit">${draft4[group][bk].map((p, i) => `<div class="row">
          <span class="badge b-blue">جفت ${fa(i + 1)}</span>
          <span class="side drive">راست</span><select data-d4="${bk}:${i}:0">${opt(p[0])}</select>
          <span class="side reves">چپ</span><select data-d4="${bk}:${i}:1">${opt(p[1])}</select>
        </div>`).join('')}</div></div>`;
      return `<h2>روز ۴ · جفت‌های ثابت · گروه ${group}</h2>
        <p class="lead">پیشنهاد جفت‌ها از داده‌های روز ۱ تا ۳ ساخته شده. هر تغییری لازم است بدهید و بعد تأیید کنید.</p>
        ${jokerNote()}
        <div class="grid2">
          ${block('b1', 'بلوک اول · پرهماهنگ‌ترین جفت‌ها', 'جفت‌هایی که بیشتر از انتظار سطح فردی‌شان نتیجه گرفته‌اند (بیشترین هماهنگی کل).')}
          ${block('b2', 'بلوک دوم · جفت‌های متعادل', 'نفر اول با آخر، دوم با یکی مانده به آخر... بهترها باید ضعیف‌تر را بکشند.')}
        </div>
        <div class="row"><button class="btn" data-act="confirm4">تأیید جفت‌ها و ساخت برنامه</button>
        <button class="btn ghost" style="color:var(--ink)" data-act="resuggest4">پیشنهاد دوباره</button></div>`;
    }
    const ms = E.day4Matches(state, group);
    const pairsN = d4.b1.length;
    setTimerDefault(pairsN === 4 ? 16 : 10);
    return `<h2>روز ۴ · جفت‌های ثابت · گروه ${group}</h2>
      <p class="lead">دو بلوک، هر بلوک یک دوره‌ی کامل بین جفت‌ها. ${pairsN === 4 ? '' : 'در هر دور یک جفت استراحت می‌کند. '}نمره‌ی مربی برای هم‌تیمی جوکر ۷۰٪ وزن می‌گیرد.</p>${ruleBox(4)}
      <div class="card">${progress(ms)}<div class="row" style="margin-top:8px"><button class="btn small ghost" style="color:var(--red)" data-act="reset4">ویرایش جفت‌ها (نتایج روز ۴ پاک می‌شود)</button></div></div>
      ${roundsHtml(ms, { keyFn: m => m.block + '-' + m.round, titleFn: m => `بلوک ${fa(m.block)} · دور ${fa(m.round)}` })}`;
  }
  const draft4 = {};
  view.addEventListener('change', e => {
    const s = e.target.dataset.d4;
    if (!s) return;
    const [bk, i, j] = s.split(':');
    draft4[group][bk][+i][+j] = e.target.value;
  });

  const actions = {
    confirm4() {
      const d = draft4[group];
      for (const bk of ['b1', 'b2']) {
        const all = d[bk].flat();
        if (new Set(all).size !== all.length) { alert('در یک بلوک، هر بازیکن فقط یک بار باید باشد.'); return; }
      }
      state.day4[group] = JSON.parse(JSON.stringify(d));
      save(); render();
    },
    resuggest4() { draft4[group] = E.day4Suggest(state, group); render(); },
    reset4() {
      if (!confirm('جفت‌های روز ۴ و نتایج این روز پاک شود؟')) return;
      draft4[group] = state.day4[group];
      state.day4[group] = null;
      Object.keys(state.results).forEach(k => { if (k.startsWith(group + '-d4-')) delete state.results[k]; });
      save(); render();
    },
    start5() {
      if (!confirm('ترکیب روز ۵ بر اساس رتبه‌بندی فعلی قفل شود؟')) return;
      state.day5 = E.day5Setup(state); save(); render();
    },
    reset5() {
      if (!confirm('ترکیب و نتایج روز ۵ پاک شود؟')) return;
      state.day5 = null;
      Object.keys(state.results).forEach(k => { if (/^[XTL]-/.test(k)) delete state.results[k]; });
      save(); render();
    },
    exportData() {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'padel-talent-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
    },
    importData() { document.getElementById('importFile').click(); },
    syncConnect() {
      const t = document.getElementById('syncToken').value, p = document.getElementById('syncPass').value;
      if (!t || !p) { alert('کلید گیت‌هاب و رمز تیم هر دو لازم است.'); return; }
      window.Sync.configure(t, p).then(() => render());
    },
    syncNow() { window.Sync.sync({ publish: true }); },
    syncOff() { if (confirm('اتصال این دستگاه قطع شود؟ داده‌های روی گیت‌هاب دست نمی‌خورد.')) { window.Sync.disconnect(); render(); } },
    publicExport() {
      const data = buildPublic();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'data.json';
      a.click();
    },
    resetAll() {
      if (!confirm(window.Sync && window.Sync.configured() ? 'همه‌ی داده‌ها برای همه‌ی ادمین‌ها و صفحه‌ی بازیکنان پاک می‌شود. مطمئنید؟ قبلش خروجی بگیرید.' : 'همه‌ی داده‌ها (بازیکنان و نتایج) پاک شود؟ قبلش خروجی بگیرید.')) return;
      state = E.emptyState(); save(); render();
    },
    demo() {
      if (state.groups.A.players.length && !confirm('بازیکنان نمونه جایگزین لیست فعلی شوند؟')) return;
      state = E.emptyState();
      const A = ['آرمان', 'سینا', 'پویا', 'کیان', 'رادین', 'نیما', 'آرین', 'سام'];
      const B = ['امیر', 'بردیا', 'مهراد', 'آرسام', 'پارسا', 'یاسین', 'ماهان', 'هیراد', 'رهام'];
      A.forEach(n => state.groups.A.players.push({ id: 'A' + uid(), name: n }));
      B.forEach(n => state.groups.B.players.push({ id: 'B' + uid(), name: n }));
      save(); setTab('players');
    }
  };

  function viewRank() {
    const w = needGroup(); if (w) return w;
    const rows = E.ranking(state, group, 4);
    const prefs = E.sidePrefs(state, group);
    const ch = E.chemistry(state, group);
    const ids = state.groups[group].players.map(p => p.id);
    const cell = (a, b) => {
      if (a === b) return '<td class="self"></td>';
      const p = ch.pairs[ch.key([a, b])];
      if (!p) return '<td class="muted">·</td>';
      const v = p.avgChem;
      const alpha = Math.min(1, Math.abs(v) / 4);
      const bg = v >= 0 ? `rgba(14,122,79,${alpha * 0.55})` : `rgba(192,57,43,${alpha * 0.45})`;
      return `<td style="background:${bg}" title="${fa(p.n)} بازی · تفاضل واقعی ${fmt(p.avgDiff)}">${fmt(v)}</td>`;
    };
    const topPairs = Object.values(ch.pairs).sort((a, b) => b.avgChem - a.avgChem).slice(0, 5);
    return `<h2>رتبه‌بندی · گروه ${group}</h2>
      <p class="lead">نمره‌ی هر روز (۰ تا ۱۰۰) = ۵۰٪ میانگین تفاضل گیم در هر بازی (نرمال‌شده) + ۵۰٪ میانگین نمره‌ی مربی. نمره‌ی کل = میانگین روزها. چهار نفر اول برای روز ۵ امن‌اند.</p>
      <div class="card tablewrap"><table>
        <thead><tr><th>#</th><th style="text-align:right">بازیکن</th><th>روز ۱</th><th>روز ۲</th><th>روز ۳</th><th>روز ۴</th><th>کل</th><th>ساید بهتر</th></tr></thead>
        <tbody>${rows.map((r, i) => {
          const pr = prefs[r.pid];
          const dec = E.declaredSide(state, r.pid);
          const side = pr ? (pr.pref === 'drive' ? '<span class="side drive">راست</span>' : '<span class="side reves">چپ</span>') : dec ? `<span class="muted small">${dec === 'R' ? 'راست' : 'چپ'} (اعلامی)</span>` : '<span class="muted">—</span>';
          return `<tr class="${i === 3 ? 'cut' : ''} ${i < 4 && r.score != null ? 'safe' : ''}"><td>${fa(i + 1)}</td><td class="nm">${name(r.pid)}${r.withdrawn ? ' <span class="badge b-bad">انصراف</span>' : ''}</td>${r.days.map(v => `<td>${fmtScore(v)}</td>`).join('')}<td><b>${fmtScore(r.score)}</b></td><td>${side}</td></tr>`;
        }).join('')}</tbody></table></div>

      <h3>ساید راست در مقابل ساید چپ (روز ۱ و ۲)</h3>
      <div class="card tablewrap"><table>
        <thead><tr><th style="text-align:right">بازیکن</th><th>راست: تفاضل</th><th>راست: مربی</th><th>چپ: تفاضل</th><th>چپ: مربی</th></tr></thead>
        <tbody>${ids.map(pid => {
          const p = prefs[pid];
          if (!p) return `<tr><td class="nm">${name(pid)}</td><td colspan="4" class="muted">هنوز داده‌ی کافی نیست</td></tr>`;
          const dm = p.drive.markN ? p.drive.mark / p.drive.markN : null, rm = p.reves.markN ? p.reves.mark / p.reves.markN : null;
          return `<tr><td class="nm">${name(pid)}</td><td>${fmt(p.drive.diff / p.drive.n)}</td><td>${dm == null ? '—' : fa(dm.toFixed(1))}</td><td>${fmt(p.reves.diff / p.reves.n)}</td><td>${rm == null ? '—' : fa(rm.toFixed(1))}</td></tr>`;
        }).join('')}</tbody></table></div>

      <h3>ماتریس هماهنگی جفت‌ها (روز ۱ تا ۳)</h3>
      <p class="small muted">عدد = تفاضل واقعی جفت منهای تفاضلی که از سطح فردی دو نفر انتظار می‌رفت (میانگین بازی‌ها). سبز یعنی این دو نفر با هم بهتر از جمع سطح فردی‌شان بازی کرده‌اند.</p>
      <div class="card tablewrap"><table class="chem">
        <thead><tr><th></th>${ids.map(p => `<th>${name(p)}</th>`).join('')}</tr></thead>
        <tbody>${ids.map(a => `<tr><td class="nm">${name(a)}</td>${ids.map(b => cell(a, b)).join('')}</tr>`).join('')}</tbody>
      </table></div>
      ${topPairs.length ? `<div class="card"><b>هماهنگ‌ترین جفت‌ها تا اینجا:</b> ${topPairs.map(p => `${name(p.ids[0])} + ${name(p.ids[1])} <span class="badge b-ok">${fmt(p.avgChem)}</span>`).join(' · ')}</div>` : ''}`;
  }

  function viewDay5() {
    const okA = E.groupInfo(state, 'A').ok, okB = E.groupInfo(state, 'B').ok;
    if (!okA || !okB) return '<div class="warn">هر دو گروه باید ۷ تا ۱۰ بازیکن داشته باشند.</div>';
    if (!state.day5) {
      const p = E.day5Setup(state);
      const list = (ids, cls) => ids.map(id => `<li class="${cls || ''}">${name(id)}</li>`).join('');
      const incomplete = ['A', 'B'].some(g => [1, 2, 3, 4].some(d => { const ms = E.dayMatches(state, g, d); return !ms.length || ms.some(m => !E.isDone(state, m.id)); }));
      return `<h2>روز ۵ · مسابقه‌ی جابه‌جایی</h2>
        <p class="lead">رتبه‌ی ۵ تا آخر گروه A به‌همراه ۴ نفر اول گروه B در زمین ۱ و ۲ رقابت می‌کنند. ۴ نفر اول این جمع وارد گروه A می‌شوند (گروه A همیشه ۸ نفر می‌شود). در تساوی، بازیکن A جایش را حفظ می‌کند.</p>
        ${incomplete ? '<div class="warn">همه‌ی بازی‌های روز ۱ تا ۴ هنوز ثبت نشده. ترکیب پایین بر اساس داده‌های فعلی است.</div>' : ''}
        <div class="verdict">
          <div class="card"><b>زمین ۱ و ۲ · جابه‌جایی</b><br><span class="small muted">گروه A (در خطر)</span><ol>${list(p.a, 'down')}</ol><span class="small muted">گروه B (چالشگر)</span><ol>${list(p.b, 'up')}</ol></div>
          <div class="card"><b>زمین ۳ · چهار نفر اول A</b><ol>${list(p.aTop)}</ol></div>
          <div class="card"><b>زمین ۴ · بقیه‌ی گروه B</b><ol>${list(p.bLow)}</ol></div>
        </div>
        <button class="btn" data-act="start5">قفل ترکیب و شروع روز ۵</button>`;
    }
    const d = E.day5Matches(state);
    const res = E.day5Result(state);
    const [m1, m2] = d.size === 8 ? [15, 13] : [15, 9];
    setTimerDefault(m1);
    const all = d.cross.concat(d.top, d.low);
    const crossTable = `<div class="card tablewrap"><table>
      <thead><tr><th>#</th><th style="text-align:right">بازیکن</th><th>گروه فعلی</th><th>بازی</th><th>میانگین تفاضل</th><th>نمره‌ی مربی</th><th>امتیاز</th><th>نتیجه</th></tr></thead>
      <tbody>${res.crossRows.map((r, i) => {
        const g = E.playerGroup(state, r.pid);
        const outc = i < 4 ? (g === 'A' ? '<span class="badge b-ok">می‌ماند در A</span>' : '<span class="badge b-ok">صعود به A</span>') : (g === 'A' ? '<span class="badge b-bad">سقوط به B</span>' : '<span class="badge b-warn">می‌ماند در B</span>');
        return `<tr class="${i === 3 ? 'cut' : ''}"><td>${fa(i + 1)}</td><td class="nm">${name(r.pid)}</td><td>${g}</td><td>${fa(r.n)}</td><td>${fmt(r.avgDiff)}</td><td>${r.avgMark == null ? '—' : fa(r.avgMark.toFixed(1))}</td><td><b>${fmtScore(r.score)}</b></td><td>${outc}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    const ol = ids => `<ol>${ids.map(id => `<li>${name(id)}${res.movedUp.includes(id) ? ' <span class="up">▲</span>' : ''}${res.movedDown.includes(id) ? ' <span class="down">▼</span>' : ''}</li>`).join('')}</ol>`;
    return `<h2>روز ۵ · مسابقه‌ی جابه‌جایی</h2>
      <p class="lead">زمین ۱ و ۲: بخش اول «گروه مقابل گروه»، بخش دوم «جفت‌های مختلط» که در آن هر بازیکن B با هر بازیکن A یک بار هم‌تیمی می‌شود. زمین ۳ و ۴ هم‌زمان بازی می‌کنند.</p>${ruleBox(5)}
      <div class="card">${progress(all)}<div class="row" style="margin-top:8px"><button class="btn small ghost" style="color:var(--red)" data-act="reset5">باز کردن قفل روز ۵ (نتایج روز ۵ پاک می‌شود)</button></div></div>
      <h3>جدول جابه‌جایی ${res.done ? '<span class="badge b-ok">نهایی</span>' : '<span class="badge b-warn">در جریان</span>'}</h3>
      ${crossTable}
      <div class="verdict">
        <div class="card"><b>گروه A جدید</b>${ol(res.newA)}</div>
        <div class="card"><b>گروه B جدید</b>${ol(res.newB)}</div>
      </div>
      <h3>زمین ۱ و ۲ · بخش اول: گروه مقابل گروه</h3>
      ${roundsHtml(d.cross.filter(m => m.part === 1))}
      <h3>زمین ۱ و ۲ · بخش دوم: جفت‌های مختلط</h3>
      ${roundsHtml(d.cross.filter(m => m.part === 2))}
      <h3>زمین ۳ · چهار نفر اول گروه A</h3>
      ${roundsHtml(d.top, { titleFn: m => `بازی ${fa(m.round)}` })}
      <div class="card small">رتبه‌ی زمین ۳: ${res.topRows.map((r, i) => `${fa(i + 1)}. ${name(r.pid)} (${fmtScore(r.score)})`).join(' · ')}</div>
      <h3>زمین ۴ · بقیه‌ی گروه B</h3>
      ${d.low.length ? roundsHtml(d.low, { titleFn: m => `دور ${fa(m.round)}` }) : '<div class="card muted">بازیکنی برای این زمین نیست.</div>'}
      ${res.lowRows.length ? `<div class="card small">رتبه‌ی زمین ۴: ${res.lowRows.map((r, i) => `${fa(i + 1)}. ${name(r.pid)} (${fmtScore(r.score)})`).join(' · ')}</div>` : ''}`;
  }

  function viewData() {
    return `<h2>پشتیبان و تنظیمات</h2>
      <p class="lead">داده‌ها فقط در همین مرورگر ذخیره می‌شوند. آخر هر روز یک فایل خروجی بگیرید.</p>
      <div class="card row">
        <button class="btn" data-act="exportData">دانلود فایل پشتیبان</button>
        <button class="btn light" data-act="importData">بازیابی از فایل</button>
        <input type="file" id="importFile" accept="application/json" hidden>
      </div>
      <div class="card">
        <b>همگام‌سازی بین ادمین‌ها</b>
        <p class="small muted" style="margin:4px 0 8px">با وارد کردن کلید گیت‌هاب و رمز تیم، نتایج بین همه‌ی ادمین‌ها مشترک می‌شود و صفحه‌ی بازیکنان خودکار به‌روز می‌شود (حداکثر هر ۶ دقیقه یک بار). داده‌های کامل با رمز تیم رمزگذاری می‌شوند. هر ادمین باید روی دستگاه خودش یک بار این‌ها را وارد کند.</p>
        <div class="row">
          <input id="syncToken" type="password" placeholder="کلید گیت‌هاب (github_pat_…)" autocomplete="off" style="flex:1;min-width:220px;border:1px solid var(--line);border-radius:8px;padding:7px 10px" value="">
          <input id="syncPass" type="password" placeholder="رمز تیم" autocomplete="off" style="flex:1;min-width:160px;border:1px solid var(--line);border-radius:8px;padding:7px 10px">
        </div>
        <div class="row" style="margin-top:8px">
          <button class="btn" data-act="syncConnect">${window.Sync && window.Sync.configured() ? 'به‌روزرسانی کلیدها' : 'اتصال'}</button>
          <button class="btn light" data-act="syncNow">همگام‌سازی و انتشار الان</button>
          ${window.Sync && window.Sync.configured() ? '<button class="btn ghost" style="color:var(--red)" data-act="syncOff">قطع اتصال این دستگاه</button>' : ''}
        </div>
        <p class="small" id="syncText" style="margin:8px 0 0">${window.Sync ? window.Sync.status.text : ''}</p>
        <label class="row small" style="margin-top:8px"><input type="checkbox" id="absZero" ${state.settings.absentZero ? 'checked' : ''}> روز غیبت با امتیاز صفر حساب شود (پیش‌فرض: حساب نمی‌شود و فقط روزهای حاضر میانگین گرفته می‌شود)</label>
        <label class="row small" style="margin-top:8px"><input type="checkbox" id="pubScores" ${state.settings.publicScores !== false ? 'checked' : ''}> نمایش امتیاز (۰ تا ۱۰۰) در صفحه‌ی بازیکنان</label>
      </div>
      <div class="card">
        <b>صفحه‌ی بازیکنان</b>
        <p class="small muted" style="margin:4px 0 8px">فایل <code>data.json</code> را می‌سازد: برنامه‌ی دورها، نتیجه‌ها، رتبه (بدون عدد) و نتیجه‌ی روز ۵. نمره‌ی مربی و ماتریس هماهنگی داخلش نیست. این فایل را داخل پوشه‌ی <code>public</code> بگذارید و آپلود کنید.</p>
        <button class="btn" data-act="publicExport">ساخت فایل برای بازیکنان</button>
      </div>
      <div class="card">
        <b>وزن نمره‌ی مربی</b>
        <div class="row"><input type="range" id="cw" min="0" max="100" step="10" value="${Math.round(state.settings.coachWeight * 100)}">
        <span id="cwv">${fa(Math.round(state.settings.coachWeight * 100))}٪ مربی · ${fa(100 - Math.round(state.settings.coachWeight * 100))}٪ نتیجه</span></div>
      </div>
      <div class="card row">
        <button class="btn light" data-act="demo">بارگذاری بازیکنان نمونه</button>
        <button class="btn danger" data-act="resetAll">پاک کردن همه‌چیز</button>
      </div>`;
  }
  view.addEventListener('change', e => {
    if (e.target.dataset && e.target.dataset.wd) {
      const pid = e.target.dataset.wd; const v = e.target.value;
      state.withdrawn = state.withdrawn || {};
      if (v) state.withdrawn[pid] = +v; else delete state.withdrawn[pid];
      save(); render(); return;
    }
    if (e.target.id === 'absZero') { state.settings.absentZero = e.target.checked; save(); return; }
    if (e.target.id === 'pubScores') { state.settings.publicScores = e.target.checked; save(); return; }
    if (e.target.id === 'importFile') {
      const f = e.target.files[0]; if (!f) return;
      f.text().then(t => {
        try { state = Object.assign(E.emptyState(), JSON.parse(t)); save(); alert('بازیابی شد.'); render(); }
        catch (err) { alert('فایل معتبر نیست.'); }
      });
    }
  });
  view.addEventListener('input', e => {
    if (e.target.id === 'cw') {
      const v = +e.target.value;
      state.settings.coachWeight = v / 100; save();
      document.getElementById('cwv').textContent = `${fa(v)}٪ مربی · ${fa(100 - v)}٪ نتیجه`;
    }
  });

  // ---------- timer ----------
  const tMin = document.getElementById('tMin'), tDisp = document.getElementById('tDisp'), tStart = document.getElementById('tStart'), tBox = document.getElementById('timer');
  let tLeft = 13 * 60, tRun = null, tUserSet = false;
  function tShow() {
    const s = Math.abs(tLeft);
    tDisp.textContent = (tLeft < 0 ? '-' : '') + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    tBox.classList.toggle('ending', tLeft <= 60 && tLeft > 0);
    tBox.classList.toggle('over', tLeft <= 0);
  }
  function beep(n) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.3, ctx.currentTime + i * 0.4);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.4 + 0.3);
        o.start(ctx.currentTime + i * 0.4); o.stop(ctx.currentTime + i * 0.4 + 0.32);
      }
    } catch (e) { /* ignore */ }
  }
  function setTimerDefault(min) {
    return;
    if (tRun || tUserSet) return;
    tMin.value = min; tLeft = min * 60; tShow();
  }
  tMin.addEventListener('change', () => { tUserSet = true; if (!tRun) { tLeft = (+tMin.value || 1) * 60; tShow(); } });
  tStart.addEventListener('click', () => {
    if (tRun) { clearInterval(tRun); tRun = null; tStart.textContent = 'ادامه'; return; }
    tStart.textContent = 'توقف';
    tRun = setInterval(() => {
      tLeft--; tShow();
      if (tLeft === 60) beep(1);
      if (tLeft === 0) beep(3);
    }, 1000);
  });
  document.getElementById('tReset').addEventListener('click', () => {
    clearInterval(tRun); tRun = null; tStart.textContent = 'شروع';
    tUserSet = false; tLeft = (+tMin.value || 1) * 60; tShow();
  });

  // ---------- public snapshot for players (no coach marks, no scores) ----------
  function buildPublic(s) {
    if (s && s !== state) { const keep = state; state = s; try { return buildPublic(); } finally { state = keep; } }
    const showScores = state.settings.publicScores !== false;
    const nm = id => E.playerName(state, id);
    const mOut = m => {
      const r = state.results[m.id] || {};
      const nmf = id => nm(id) + ((m.fill || []).includes(id) ? ' (جانشین)' : '');
      const o = { round: m.round, court: m.court, t1: m.t1.map(nmf), t2: m.t2.map(nmf), rest: (m.rest || []).map(nm), sided: !!m.sided };
      if (m.block) o.block = m.block;
      if (m.part) o.part = m.part;
      if (E.isDone(state, m.id)) { o.s1 = r.s1; o.s2 = r.s2; }
      return o;
    };
    const out = { generatedAt: new Date().toISOString(), groups: {}, days: {}, ranking: {}, day5: null, rules: {} };
    [1, 2, 3, 4, 5].forEach(d => { out.rules[d] = rule(d); });
    for (const g of E.GROUPS) {
      out.groups[g] = E.people(state, g).filter(p => !(state.withdrawn || {})[p.id]).map(p => p.name);
      if (!E.groupInfo(state, g).ok) continue;
      out.days[g] = {};
      for (const d of [1, 2, 3, 4]) out.days[g][d] = E.dayMatches(state, g, d).map(mOut);
      const played = [1, 2, 3, 4].some(d => E.dayMatches(state, g, d).some(m => E.isDone(state, m.id)));
      out.ranking[g] = played ? E.ranking(state, g, 4).filter(r => r.score != null).map(r => showScores ? { name: nm(r.pid), score: Math.round(r.score), days: r.days.map(v => v == null ? null : Math.round(v)) } : nm(r.pid)) : [];
    }
    if (state.day5) {
      const d = E.day5Matches(state), res = E.day5Result(state);
      out.day5 = {
        cross: d.cross.map(mOut), top: d.top.map(mOut), low: d.low.map(mOut),
        done: res.done,
        newA: res.done ? res.newA.map(nm) : null, newB: res.done ? res.newB.map(nm) : null,
        up: res.done ? res.movedUp.map(nm) : [], down: res.done ? res.movedDown.map(nm) : []
      };
    }
    return out;
  }

  // ---------- help ----------
  function helpBox(t) {
    const h = window.GUIDE.help[t];
    if (!h) return '';
    let parts = '';
    for (let i = 0; i < h.length; i += 2) parts += `<h4>${h[i]}</h4>${h[i + 1]}`;
    const legend = ['d1', 'd2', 'd3', 'd4', 'd5'].includes(t)
      ? `<div class="legend"><b>نمره‌ی مربی:</b> ${[1, 2, 3, 4, 5].map(v => `<span><b>${fa(v)}</b> ${window.GUIDE.markLabels[v]}</span>`).join('')}</div>` : '';
    return legend + `<details class="help"><summary>توضیح کامل این بخش</summary><div class="help-body">${parts}<p class="small"><a href="#" data-goto="help">راهنمای کامل برنامه ←</a></p></div></details>`;
  }
  function viewHelp() {
    return `<h2>راهنمای کامل برنامه</h2>
      <p class="lead">روی هر عنوان بزنید تا باز شود.</p>
      ${window.GUIDE.full.map(([t, b], i) => `<details class="help guide" ${i === 0 ? 'open' : ''}><summary>${t}</summary><div class="help-body">${b}</div></details>`).join('')}`;
  }
  view.addEventListener('click', e => {
    const a = e.target.closest('[data-goto]');
    if (a) { e.preventDefault(); setTab(a.dataset.goto); window.scrollTo(0, 0); }
  });

  // ---------- main render ----------
  function render() {
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('#groupbar button').forEach(b => b.classList.toggle('on', b.dataset.group === group));
    document.getElementById('groupbar').classList.toggle('hidden', ['help', 'players', 'd5', 'data'].includes(tab));
    const views = { help: viewHelp, players: viewPlayers, d1: () => viewAmericano(1), d2: () => viewAmericano(2), d3: viewMexicano, d4: viewDay4, rank: viewRank, d5: viewDay5, data: viewData };
    try { view.innerHTML = helpBox(tab) + (views[tab] || viewPlayers)(); }
    catch (err) { console.error(err); view.innerHTML = `<div class="warn">خطا در نمایش: ${esc(err.message)}</div>`; }
  }
  // ---------- shared state API (used by sync.js) ----------
  let pendingRender = false;
  function safeRender() {
    const a = document.activeElement;
    if (a && view.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { pendingRender = true; return; }
    const y = window.scrollY; render(); window.scrollTo(0, y);
  }
  view.addEventListener('focusout', () => { if (pendingRender) { pendingRender = false; setTimeout(safeRender, 50); } });
  window.App = {
    get state() { return state; },
    persist,
    buildPublic,
    replaceState(s) {
      const before = JSON.stringify(state);
      state = Object.assign(E.emptyState(), s);
      persist();
      if (JSON.stringify(state) !== before) safeRender();
    }
  };
  const syncEl = document.getElementById('syncStatus');
  if (window.Sync) {
    window.Sync.onStatus(st => {
      if (!syncEl) return;
      syncEl.className = 'sync ' + st.kind;
      syncEl.textContent = { off: 'فقط همین دستگاه', ok: 'همگام ✓', busy: 'در حال همگام‌سازی…', pending: 'در انتظار ارسال', error: 'خطای همگام‌سازی' }[st.kind] || '';
      syncEl.title = st.text;
      const d = document.getElementById('syncText'); if (d) d.textContent = st.text;
    });
    window.Sync.init();
  }
  tShow();
  document.getElementById('timer').style.display = 'none';   // game-based format: no round timer
  render();
})();
