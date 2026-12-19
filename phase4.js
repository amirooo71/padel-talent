// Phase 2 / day 4: new group rosters + fixed rotation schedule entered as "manual" matches.
// Old data is kept in state.archive (nothing is deleted).
(function () {
  const norm = s => String(s || '').replace(/[آأإ]/g, 'ا').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();

  // key -> name fragment used to find the existing player (in either group)
  const KEYS = {
    iman: 'ایمان', saman: 'سامان', arad: 'اراد', farbod: 'فربد', tavana: 'توانا', kaveh: 'کاوه',
    kiani: 'کیانی', sobhan: 'سبحان', khorram: 'خرم', ojaghi: 'اجاقی', parham: 'پرهام', sadr: 'صدر',
    homayoun: 'همایون', karimi: 'کریمی', ali: 'قاعدی'
  };
  const NEW = { behrad: 'بهراد امامی فر', guest: 'مهمان' };

  const ROSTER = {
    A: ['iman', 'kaveh', 'saman', 'tavana', 'arad', 'farbod', 'behrad', 'guest'],
    B: ['kiani', 'homayoun', 'sobhan', 'karimi', 'khorram', 'ali', 'ojaghi', 'sadr', 'parham']
  };

  // round-robin: A (8 players) 7 rounds; B (9 players) 9 rounds, one rests each round
  function schedA(ids) {
    const out = [];
    for (let r = 0; r < 7; r++) {
      const m = k => ((r + k) % 7 + 7) % 7;
      const pairs = [[7, r], [m(1), m(-1)], [m(2), m(-2)], [m(3), m(-3)]];
      [[0, 1], [2, 3]].forEach(([a, b], c) => out.push({ round: r + 1, court: c + 1, t1: pairs[a].map(i => ids[i]), t2: pairs[b].map(i => ids[i]), sided: false }));
    }
    return out;
  }
  function schedB(ids) {
    const out = [];
    for (let r = 0; r < 9; r++) {
      const m = k => ((r + k) % 9 + 9) % 9;
      const pairs = [1, 2, 3, 4].map(k => [m(k), m(-k)]);
      [[0, 1], [2, 3]].forEach(([a, b], c) => out.push({ round: r + 1, court: c + 1, t1: pairs[a].map(i => ids[i]), t2: pairs[b].map(i => ids[i]), sided: false, rest: [ids[r]] }));
    }
    return out;
  }

  function find(state, frag) {
    const f = norm(frag);
    const hits = [];
    for (const g of ['A', 'B']) state.groups[g].players.forEach(p => {
      if (norm(p.name).includes(f)) hits.push(p);
      if (p.sub && norm(p.sub.name).includes(f)) hits.push(p.sub);
    });
    return hits;
  }

  // returns {ok, error, state}
  function apply(state) {
    if (state.phase === 4) return { ok: false, error: 'مرحله‌ی روز ۴ قبلاً روی این دستگاه اعمال شده است.' };
    const found = {}, problems = [];
    for (const [k, frag] of Object.entries(KEYS)) {
      const h = find(state, frag);
      if (h.length !== 1) problems.push(`«${frag}»: ${h.length ? 'بیش از یک نفر' : 'پیدا نشد'}`);
      else found[k] = h[0];
    }
    if (problems.length) return { ok: false, error: 'این بازیکن‌ها پیدا نشدند:\n' + problems.join('\n') };

    const archive = JSON.parse(JSON.stringify(Object.assign({}, state, { archive: undefined })));
    const used = new Set(Object.values(found).map(p => p.id));
    let n = 100;
    const newId = g => { let id; do { id = g + (n++); } while (used.has(id)); used.add(id); return id; };

    const groups = { A: { players: [] }, B: { players: [] } };
    const ids = { A: [], B: [] };
    for (const g of ['A', 'B']) {
      for (const k of ROSTER[g]) {
        let p;
        if (found[k]) p = { id: found[k].id, name: found[k].name, side: found[k].side };
        else p = { id: newId(g), name: NEW[k] };
        if (!p.side) delete p.side;
        groups[g].players.push(p);
        ids[g].push(p.id);
      }
    }
    const next = Object.assign({}, state);
    next.archive = Object.assign({ savedAt: new Date().toISOString() }, archive);
    next.phase = 4;
    next.groups = Object.assign({}, state.groups, groups);
    next.results = {};
    next.frozen = {};
    next.absence = {};
    next.withdrawn = {};
    next.day4 = {};
    next.day5 = null;
    const st = next.settings = JSON.parse(JSON.stringify(state.settings || {}));
    st.dayMode = { A: { 1: 'manual', 2: 'manual', 3: 'manual', 4: 'manual' }, B: { 1: 'manual', 2: 'manual', 3: 'manual', 4: 'manual' } };
    st.manual = { 'A-d4': schedA(ids.A), 'B-d4': schedB(ids.B) };
    st.dayTitles = { 4: 'چرخشی (هم‌تیمی هر دور عوض می‌شود)' };
    st.games = Object.assign({}, st.games, { 4: { mode: 'first', n: 4 } });
    return { ok: true, state: next };
  }

  window.Phase4 = { apply, KEYS, ROSTER };
  if (typeof module !== 'undefined') module.exports = window.Phase4;
})();
