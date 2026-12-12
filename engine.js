/* Padel talent scouting engine: schedules, scoring, rankings. Pure functions over `state`. */
(function (root) {
  const S = (typeof module !== 'undefined') ? require('./schedules.js') : root;
  const { AMERICANO, SEED, PAIRS_RR, QUAD, SIX, CROSS } = S;

  const GROUPS = ['A', 'B'];
  const MIN_N = 7, MAX_N = 10;

  function emptyState() {
    return {
      version: 1,
      groups: { A: { players: [] }, B: { players: [] } },
      results: {},      // matchId -> {s1, s2, marks:{pid:1..5}}
      frozen: {},       // `${g}-d3-r${n}` -> round object (fixed once a result is entered)
      day4: { A: null, B: null },
      day5: null,
      absence: {},      // pid -> [days absent]
      withdrawn: {},    // pid -> first day not playing any more
      settings: { coachWeight: 0.5 }
    };
  }

  const isJoker = id => typeof id === 'string' && id.startsWith('J');
  const jokerId = tag => 'J' + tag;

  // every person in a group: original players and substitutes
  function people(state, g) {
    const out = [];
    state.groups[g].players.forEach(p => { out.push(p); if (p.sub) out.push(p.sub); });
    return out;
  }
  function findPerson(state, id) {
    for (const g of GROUPS) { const p = people(state, g).find(x => x.id === id); if (p) return p; }
    return null;
  }
  function playerName(state, id) {
    if (isJoker(id)) return 'جوکر';
    const p = findPerson(state, id);
    return p ? p.name : '?';
  }
  function playerGroup(state, id) {
    for (const g of GROUPS) if (people(state, g).some(x => x.id === id)) return g;
    return null;
  }

  // ---------- attendance ----------
  function isAbsent(state, pid, day) {
    if (!pid || isJoker(pid)) return false;
    const a = (state.absence || {})[pid];
    if (a && a.includes(day)) return true;
    const w = (state.withdrawn || {})[pid];
    if (w && day >= w) return true;
    const p = findPerson(state, pid);
    if (p && p.fromDay && day < p.fromDay) return true;   // substitute not joined yet
    return false;
  }
  // who actually plays a seeded place on a given day
  function resolve(state, g, pid, day) {
    if (!pid || isJoker(pid)) return pid;
    const p = state.groups[g].players.find(x => x.id === pid);
    let who = pid;
    if (p && p.sub && day >= p.sub.fromDay) who = p.sub.id;
    return isAbsent(state, who, day) ? 'J' + g + '-' + who : who;
  }

  function groupInfo(state, g) {
    const ps = state.groups[g].players;
    const n = ps.length;
    if (n < MIN_N || n > MAX_N) return { n, ok: false };
    const tableN = n === 7 ? 8 : n;
    const slots = {};
    SEED[n].forEach((slot, i) => { slots[slot] = ps[i].id; });
    if (n === 7) slots[8] = jokerId(g);
    return { n, ok: true, tableN, slots, joker: n === 7 };
  }

  // ---------- results helpers ----------
  function isDone(state, id) {
    const r = state.results[id];
    return !!r && Number.isFinite(r.s1) && Number.isFinite(r.s2);
  }

  // ---------- Day 1 & 2: Americano ----------
  function americano(state, g, day) {
    const info = groupInfo(state, g);
    if (!info.ok) return [];
    const table = AMERICANO[info.tableN];
    const out = [];
    const fillCount = {};
    const offSide = {};
    table.forEach((rd, ri) => {
      let ms = rd.m.slice();
      if (ri % 2 === 1) ms = ms.slice().reverse(); // swap courts on even rounds
      const R = s => resolve(state, g, info.slots[s], day);
      let rest = rd.rest.map(R).filter(x => !isJoker(x));   // absent players are not listed at all
      const fill = [];
      const take = id => {
        if (!(isJoker(id) && id.includes('-')) || !rest.length) return id;   // only absence gaps
        rest.sort((a, b) => (fillCount[a] || 0) - (fillCount[b] || 0));
        const who = rest.shift();
        fillCount[who] = (fillCount[who] || 0) + 1;
        fill.push(who);
        return who;
      };
      ms.forEach((m, ci) => {
        let t1 = orientDeclared(state, m[0].map(R).map(take), offSide);
        let t2 = orientDeclared(state, m[1].map(R).map(take), offSide);
        if (day === 2) { t1 = t1.slice().reverse(); t2 = t2.slice().reverse(); }
        out.push({ id: `${g}-d${day}-r${ri + 1}-c${ci + 1}`, g, day, round: ri + 1, court: ci + 1, t1, t2, rest: null, fill: fill.slice(), sided: true });
      });
      out.filter(x => x.round === ri + 1).forEach(x => { x.rest = rest.slice(); x.fill = fill.slice(); });
    });
    return out;
  }

  // ---------- statistics ----------
  function collect(state, matches, opts = {}) {
    const st = {};
    const get = id => st[id] || (st[id] = { n: 0, diff: 0, bonus: 0, mark: 0, markN: 0, drive: { n: 0, diff: 0, mark: 0, markN: 0 }, reves: { n: 0, diff: 0, mark: 0, markN: 0 }, withJoker: false });
    for (const m of matches) {
      if (!isDone(state, m.id)) continue;
      const r = state.results[m.id];
      const d = r.s1 - r.s2;
      [[m.t1, d], [m.t2, -d]].forEach(([team, dd]) => {
        team.forEach((pid, idx) => {
          if (isJoker(pid)) return;
          if (m.fill && m.fill.includes(pid)) {   // stand-in from the rest bench: game result not counted, coach mark is
            const mk0 = r.marks && r.marks[pid];
            if (Number.isFinite(mk0)) {
              const s0 = get(pid); s0.mark += mk0; s0.markN++;
              if (m.sided) { const sd = idx === 0 ? s0.drive : s0.reves; sd.mark += mk0; sd.markN++; }
            }
            return;
          }
          const s = get(pid);
          s.n++; s.diff += dd;
          if (opts.bonus && m.bonus) s.bonus += m.bonus;
          if (team.some(x => isJoker(x) || (m.fill && m.fill.includes(x)))) s.withJoker = true;
          const mk = r.marks && r.marks[pid];
          if (Number.isFinite(mk)) { s.mark += mk; s.markN++; }
          if (m.sided) {
            const side = idx === 0 ? s.drive : s.reves;
            side.n++; side.diff += dd;
            if (Number.isFinite(mk)) { side.mark += mk; side.markN++; }
          }
        });
      });
    }
    return st;
  }

  // Normalised score 0..100 for a set of players given stats
  function scoreTable(state, pids, st, opts = {}) {
    const cw = opts.coachWeight != null ? opts.coachWeight : state.settings.coachWeight;
    const rows = pids.map(pid => {
      const s = st[pid];
      if (!s || !s.n) return { pid, n: 0, avgDiff: null, avgMark: null, score: null };
      return { pid, n: s.n, avgDiff: (s.diff + s.bonus) / s.n, avgMark: s.markN ? s.mark / s.markN : null, withJoker: s.withJoker };
    });
    const ds = rows.filter(r => r.avgDiff != null).map(r => r.avgDiff);
    const lo = Math.min(...ds), hi = Math.max(...ds);
    rows.forEach(r => {
      if (r.avgDiff == null) return;
      const dn = hi > lo ? (r.avgDiff - lo) / (hi - lo) * 100 : 50;
      if (r.avgMark == null) { r.score = dn; return; }
      const cn = (r.avgMark - 1) / 4 * 100;
      let w = cw;
      if (opts.jokerBoost && r.withJoker) w = Math.max(w, 0.7);
      r.score = (1 - w) * dn + w * cn;
    });
    return rows;
  }

  function realIds(state, g) { return people(state, g).map(p => p.id); }

  function dayMatches(state, g, day) {
    if (day === 1 || day === 2) return americano(state, g, day);
    if (day === 3) return mexicano(state, g).matches;
    if (day === 4) return day4Matches(state, g);
    return [];
  }

  function dayScores(state, g, day) {
    const ms = dayMatches(state, g, day);
    const st = collect(state, ms, { bonus: day === 3 });
    return scoreTable(state, realIds(state, g), st, { jokerBoost: day === 4 });
  }

  // Overall ranking for days 1..upTo. Returns [{pid, days:[...], score}] sorted.
  function ranking(state, g, upTo) {
    const ids = realIds(state, g);
    const perDay = [];
    for (let d = 1; d <= upTo; d++) perDay.push(dayScores(state, g, d));
    const zero = state.settings && state.settings.absentZero;
    const rows = ids.map((pid, est) => {
      const days = perDay.map((t, di) => {
        const v = (t.find(r => r.pid === pid) || {}).score ?? null;
        if (v == null && zero && isAbsent(state, pid, di + 1) && !(findPerson(state, pid) || {}).fromDay) return 0;
        return v;
      });
      const vals = days.filter(v => v != null);
      return { pid, est, days, score: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, withdrawn: !!(state.withdrawn || {})[pid] };
    });
    rows.sort((a, b) => {
      if (a.score == null && b.score == null) return a.est - b.est;
      if (a.score == null) return 1;
      if (b.score == null) return -1;
      return (b.score - a.score) || (a.est - b.est);
    });
    return rows;
  }

  // ---------- side preference (from days 1-2) ----------
  function sidePrefs(state, g) {
    const st = collect(state, americano(state, g, 1).concat(americano(state, g, 2)));
    const out = {};
    for (const pid of realIds(state, g)) {
      const s = st[pid];
      if (!s || !s.drive.n || !s.reves.n) { out[pid] = null; continue; }
      const val = x => x.diff / x.n + (x.markN ? (x.mark / x.markN - 3) : 0);
      const dv = val(s.drive), rv = val(s.reves);
      out[pid] = { pref: dv >= rv ? 'drive' : 'reves', drive: s.drive, reves: s.reves, dv, rv };
    }
    return out;
  }

  // side the coach declared for a player: 'R' (right), 'L' (left) or null (both)
  function declaredSide(state, pid) {
    const p = findPerson(state, pid);
    return p && (p.side === 'R' || p.side === 'L') ? p.side : null;
  }
  // put each player of a pair on the declared side when possible; [0] = right, [1] = left
  // off = running count of games each player has had to play off his declared side;
  // when both partners declared the same side, the one who has been moved less often moves this time
  function orientDeclared(state, pair, off) {
    const [x, y] = pair;
    const sx = declaredSide(state, x), sy = declaredSide(state, y);
    if (sx && sx === sy && off) {
      const ox = off[x] || 0, oy = off[y] || 0;
      const mover = ox < oy ? x : oy < ox ? y : (Object.values(off).length % 2 ? x : y);
      off[mover] = (off[mover] || 0) + 1;
      const stay = mover === x ? y : x;
      return sx === 'R' ? [stay, mover] : [mover, stay];
    }
    const keep = (sx === 'R') + (sy === 'L'), swap = (sy === 'R') + (sx === 'L');
    return swap > keep ? [y, x] : [x, y];
  }
  // measured preference (days 1-2) first, otherwise the declared side
  function effPrefs(state, g) {
    const m = sidePrefs(state, g), out = {};
    for (const pid of realIds(state, g)) {
      const d = declaredSide(state, pid);
      out[pid] = m[pid] || (d ? { pref: d === 'R' ? 'drive' : 'reves', declared: true } : null);
    }
    return out;
  }

  // returns [driveId, revesId]
  function assignSides(pair, prefs, rankIdx) {
    const [a, b] = pair;
    const pa = isJoker(a) ? null : prefs[a] && prefs[a].pref;
    const pb = isJoker(b) ? null : prefs[b] && prefs[b].pref;
    const ra = rankIdx[a] ?? 99, rb = rankIdx[b] ?? 99;
    const first = ra <= rb ? a : b, second = first === a ? b : a;
    const pf = first === a ? pa : pb, ps = first === a ? pb : pa;
    if (pf === 'drive') return [first, second];
    if (pf === 'reves') return [second, first];
    if (ps === 'drive') return [second, first];
    if (ps === 'reves') return [first, second];
    return [first, second];
  }

  // ---------- Day 3: Mexicano ----------
  function mexicano(state, g) {
    const info = groupInfo(state, g);
    if (!info.ok) return { matches: [], rounds: [], total: 0 };
    const n = info.n;
    const total = { 7: 7, 8: 7, 9: 9, 10: 10 }[n];
    const active = Object.values(info.slots).map(pid => resolve(state, g, pid, 3));
    const base = ranking(state, g, 2).map(r => r.pid).filter(p => active.includes(p));
    const fillers = active.filter(isJoker);
    const baseIdx = Object.fromEntries(base.map((p, i) => [p, i]));
    const prefs = effPrefs(state, g);
    const restTable = AMERICANO[info.tableN].map(rd => rd.rest.map(s => resolve(state, g, info.slots[s], 3)));
    const pts = Object.fromEntries(base.map(p => [p, 0]));
    let prevPairs = new Set();
    const key = p => p.slice().sort().join('|');
    const rounds = [], matches = [];

    for (let r = 1; r <= total; r++) {
      const fk = `${g}-d3-r${r}`;
      let round = state.frozen[fk];
      if (!round) {
        const order = base.slice().sort((x, y) => (pts[y] - pts[x]) || (baseIdx[x] - baseIdx[y]));
        const rest = restTable[r - 1] || [];
        let bench = rest.filter(p => !isJoker(p));
        const fill = [];
        const gaps = fillers.filter(p => !rest.includes(p)).map(j => {
          if (j.includes('-') && bench.length) { const w = bench.shift(); fill.push(w); return w; }
          return j;
        });
        const playing = order.filter(p => !rest.includes(p)).concat(gaps);
        const rankNow = Object.fromEntries(order.map((p, i) => [p, i]));
        const ms = [];
        for (let c = 0; c < 2; c++) {
          const q = playing.slice(c * 4, c * 4 + 4);
          let A = [q[0], q[3]], B = [q[1], q[2]];
          if (prevPairs.has(key(A)) || prevPairs.has(key(B))) { A = [q[0], q[2]]; B = [q[1], q[3]]; }
          ms.push({ t1: assignSides(A, prefs, rankNow), t2: assignSides(B, prefs, rankNow), court: c + 1 });
        }
        round = { ms, rest: bench, fill };
      }
      const roundMatches = round.ms.map(x => ({ id: `${g}-d3-r${r}-c${x.court}`, g, day: 3, round: r, court: x.court, t1: x.t1, t2: x.t2, rest: (round.rest || []).filter(p => !isJoker(p)), fill: round.fill || [], bonus: x.court === 1 ? 1 : 0, sided: true }));
      rounds.push({ r, matches: roundMatches, frozen: !!state.frozen[fk], rest: round.rest, raw: round });
      matches.push(...roundMatches);
      const allDone = roundMatches.every(m => isDone(state, m.id));
      if (!allDone) break;
      for (const m of roundMatches) {
        const res = state.results[m.id];
        const d = res.s1 - res.s2;
        const counts = p => !isJoker(p) && !(m.fill || []).includes(p) && p in pts;
        m.t1.forEach(p => { if (counts(p)) pts[p] += d + m.bonus; });
        m.t2.forEach(p => { if (counts(p)) pts[p] += -d + m.bonus; });
      }
      prevPairs = new Set(roundMatches.flatMap(m => [key(m.t1), key(m.t2)]));
    }
    return { matches, rounds, total, pts };
  }

  // freeze a day-3 round when a result is entered
  function freezeRound(state, g, r) {
    const fk = `${g}-d3-r${r}`;
    if (state.frozen[fk]) return;
    const mx = mexicano(state, g);
    const rd = mx.rounds.find(x => x.r === r);
    if (rd) state.frozen[fk] = rd.raw;
  }

  // ---------- chemistry ----------
  function chemistry(state, g) {
    const ms = [1, 2, 3].flatMap(d => dayMatches(state, g, d)).filter(m => isDone(state, m.id));
    const st = collect(state, ms);
    const avg = id => (isJoker(id) || !st[id] || !st[id].n) ? 0 : st[id].diff / st[id].n;
    const pairs = {};
    const key = p => p.slice().sort().join('|');
    for (const m of ms) {
      const r = state.results[m.id];
      const actual = r.s1 - r.s2;
      const exp = avg(m.t1[0]) + avg(m.t1[1]) - avg(m.t2[0]) - avg(m.t2[1]);
      const delta = actual - exp;
      [[m.t1, delta, actual], [m.t2, -delta, -actual]].forEach(([t, dl, ac]) => {
        if (t.some(isJoker)) return;
        const k = key(t);
        const p = pairs[k] || (pairs[k] = { ids: t.slice().sort(), n: 0, chem: 0, diff: 0 });
        p.n++; p.chem += dl; p.diff += ac;
      });
    }
    Object.values(pairs).forEach(p => { p.avgChem = p.chem / p.n; p.avgDiff = p.diff / p.n; });
    return { pairs, avg, key };
  }

  // best perfect matching maximising chemistry (n <= 10)
  function bestMatching(ids, weight) {
    let best = null;
    function rec(rest, acc, sum) {
      if (!rest.length) { if (!best || sum > best.sum) best = { pairs: acc.slice(), sum }; return; }
      const a = rest[0];
      for (let i = 1; i < rest.length; i++) {
        const b = rest[i];
        const nr = rest.filter((_, j) => j !== 0 && j !== i);
        acc.push([a, b]); rec(nr, acc, sum + weight(a, b)); acc.pop();
      }
    }
    rec(ids, [], 0);
    return best ? best.pairs : [];
  }

  // ---------- Day 4 ----------
  function day4Suggest(state, g) {
    const info = groupInfo(state, g);
    if (!info.ok) return null;
    const active = new Set(state.groups[g].players.map(p => resolve(state, g, p.id, 4)).filter(x => !isJoker(x)));
    const rank = ranking(state, g, 3).map(r => r.pid).filter(p => active.has(p));
    const rankIdx = Object.fromEntries(rank.map((p, i) => [p, i]));
    const prefs = effPrefs(state, g);
    const ids = rank.slice();
    const target = ids.length <= 8 ? 8 : 10;
    const J = jokerId(g);
    let k = 0;
    while (ids.length < target) ids.push(k++ === 0 ? J : J + '-x' + k);
    const odd = ids.length !== rank.length;
    const ch = chemistry(state, g);
    const w = (a, b) => {
      if (isJoker(a) || isJoker(b)) return 0;
      const p = ch.pairs[ch.key([a, b])];
      return p ? p.avgChem : 0;
    };
    const b1 = bestMatching(ids, w);
    // balanced pairs: 1+N, 2+N-1 ...
    const b2 = [];
    for (let i = 0; i < ids.length / 2; i++) b2.push([ids[i], ids[ids.length - 1 - i]]);
    if (odd && ids.length - rank.length === 1) {
      const jp1 = b1.find(p => p.includes(J)).find(x => x !== J);
      const k = b2.findIndex(p => p.includes(J));
      const jp2 = b2[k].find(x => x !== J);
      if (jp1 === jp2) {
        const k2 = k > 0 ? k - 1 : k + 1;
        const other = b2[k2][1];
        b2[k2][1] = J; b2[k] = [jp2, other];
      }
    }
    const orient = pr => pr.map(p => assignSides(p, prefs, rankIdx));
    return { b1: orient(b1), b2: orient(b2) };
  }

  function day4Matches(state, g) {
    const d4 = state.day4[g];
    if (!d4) return [];
    const out = [];
    ['b1', 'b2'].forEach((bk, bi) => {
      const pairs = d4[bk].map(pr => pr.map(pid => isJoker(pid) ? pid : (isAbsent(state, pid, 4) ? 'J' + g + '-' + pid : pid)));
      const table = PAIRS_RR[pairs.length];
      if (!table) return;
      table.forEach((rd, ri) => {
        const rest = rd.rest.flatMap(i => pairs[i]).filter(x => !isJoker(x));
        rd.m.forEach((m, ci) => {
          out.push({ id: `${g}-d4-b${bi + 1}-r${ri + 1}-c${ci + 1}`, g, day: 4, block: bi + 1, round: ri + 1, court: ci + 1, t1: pairs[m[0]], t2: pairs[m[1]], rest, sided: true });
        });
      });
    });
    return out;
  }

  // ---------- Day 5 ----------
  function day5Setup(state) {
    const gone = pid => { const w = (state.withdrawn || {})[pid]; return w && w <= 5; };
    const inPlay = pid => !gone(pid) && !(findPerson(state, pid) || {}).replacedBy;
    const ra = ranking(state, 'A', 4).map(r => r.pid).filter(inPlay);
    const rb = ranking(state, 'B', 4).map(r => r.pid).filter(inPlay);
    const aTop = ra.slice(0, 4), aLow = ra.slice(4), bTop = rb.slice(0, 4), bLow = rb.slice(4);
    const a = aLow.slice();
    if (a.length % 2 === 1) a.push(jokerId('X'));
    const low = bLow.slice();
    if (low.length === 3 || low.length === 5) low.push(jokerId('R'));
    return { aTop, a, b: bTop, bLow: low, startedAt: Date.now() };
  }

  function expandCross(rd, a, b) {
    const pick = (k, i) => (k === 'a' ? a : b)[i];
    return {
      m: rd.m.map(mm => mm.map(t => [pick(t[0], t[1]), pick(t[2], t[3])])),
      rest: rd.rest.map(x => pick(x[0], x[1]))
    };
  }

  function day5Matches(stateIn) {
    const state = stateIn;
    const d5raw = state.day5;
    if (!d5raw) return { cross: [], top: [], low: [] };
    const A5 = pid => (isJoker(pid) || !isAbsent(state, pid, 5)) ? pid : 'J' + (playerGroup(state, pid) || 'X') + '-' + pid;
    const d5 = { a: d5raw.a.map(A5), b: d5raw.b.map(A5), aTop: d5raw.aTop.map(A5), bLow: d5raw.bLow.map(A5) };
    const size = d5.a.length === 4 ? 8 : 10;
    const T = CROSS[size];
    const cross = [];
    ['p1', 'p2'].forEach((pk, pi) => {
      T[pk].forEach((rd, ri) => {
        const e = expandCross(rd, d5.a, d5.b);
        e.m.forEach((m, ci) => cross.push({ id: `X-p${pi + 1}-r${ri + 1}-c${ci + 1}`, day: 5, part: pi + 1, round: ri + 1, court: ci + 1, t1: m[0], t2: m[1], rest: e.rest.filter(x => !isJoker(x)) }));
      });
    });
    const fromIdx = (tbl, ids, prefix, court) => {
      const out = [];
      tbl.forEach((rd, ri) => rd.m.forEach(m => out.push({ id: `${prefix}-r${ri + 1}`, day: 5, round: ri + 1, court, t1: m[0].map(i => ids[i]), t2: m[1].map(i => ids[i]), rest: rd.rest.map(i => ids[i]).filter(x => !isJoker(x)) })));
      return out;
    };
    const top = fromIdx(QUAD, d5.aTop, 'T', 3);
    const low = d5.bLow.length === 4 ? fromIdx(QUAD, d5.bLow, 'L', 4) : d5.bLow.length === 6 ? fromIdx(SIX, d5.bLow, 'L', 4) : [];
    return { cross, top, low, size };
  }

  function day5Result(state) {
    const d5 = state.day5;
    if (!d5) return null;
    const { cross, top, low } = day5Matches(state);
    const crossIds = d5.a.concat(d5.b).filter(x => !isJoker(x));
    const fromA = new Set(d5.a);
    const origIdx = Object.fromEntries(d5.a.map((p, i) => [p, i]).concat(d5.b.map((p, i) => [p, 100 + i])));
    const crossRows = scoreTable(state, crossIds, collect(state, cross));
    crossRows.sort((x, y) => {
      const sx = x.score ?? -1, sy = y.score ?? -1;
      if (Math.abs(sx - sy) > 1e-9) return sy - sx;
      // tie: group A player keeps the place
      const ax = fromA.has(x.pid) ? 0 : 1, ay = fromA.has(y.pid) ? 0 : 1;
      return (ax - ay) || (origIdx[x.pid] - origIdx[y.pid]);
    });
    const order = (ids, ms) => {
      const rows = scoreTable(state, ids, collect(state, ms));
      const idx = Object.fromEntries(ids.map((p, i) => [p, i]));
      rows.sort((x, y) => ((y.score ?? -1) - (x.score ?? -1)) || (idx[x.pid] - idx[y.pid]));
      return rows;
    };
    const topRows = order(d5.aTop, top);
    const lowRows = order(d5.bLow.filter(x => !isJoker(x)), low);
    const promoted = crossRows.slice(0, 4).map(r => r.pid);
    const rest = crossRows.slice(4).map(r => r.pid);
    const done = cross.every(m => isDone(state, m.id));
    return {
      crossRows, topRows, lowRows, done,
      newA: topRows.map(r => r.pid).concat(promoted),
      newB: rest.concat(lowRows.map(r => r.pid)),
      movedUp: promoted.filter(p => !fromA.has(p)),
      movedDown: rest.filter(p => fromA.has(p))
    };
  }

  const api = { people, findPerson, isAbsent, resolve, GROUPS, MIN_N, MAX_N, emptyState, isJoker, jokerId, playerName, playerGroup, groupInfo, isDone, americano, collect, scoreTable, dayMatches, dayScores, ranking, sidePrefs, effPrefs, declaredSide, assignSides, mexicano, freezeRound, chemistry, bestMatching, day4Suggest, day4Matches, day5Setup, day5Matches, day5Result };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
