// Top 100: what the best 100 managers in the world own, buy, sell and captain, gameweek by gameweek.
// Read-only towards FPL. State (the squads already fetched, and the weekly snapshots) lives in a file
// that the workflow keeps on the `top100` branch; the site gets only the small summary (top100.json).
// usage: node .github/elite.mjs <state.json> <out top100.json>
import fs from 'node:fs';

const [, , STATE = '_t/elite.json', OUT = '_site/top100.json'] = process.argv;
const UA = { 'User-Agent': 'Mozilla/5.0 (psycho-fantasy league recap)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let calls = 0;
const get = async p => {
  for (let i = 0; i < 5; i++) {
    try {
      calls++;
      const r = await fetch('https://fantasy.premierleague.com/api/' + p, { headers: UA });
      if (r.ok) return await r.json();
      if (r.status === 404) return { __404: 1 };
      await sleep(r.status === 429 ? 8000 * (i + 1) : 1500 * (i + 1));
    } catch (e) { await sleep(1500 * (i + 1)); }
  }
  return null;
};
const pool = async (items, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k]); } })); };

let S = {};
try { S = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { S = {}; }
S.sq ||= {}; S.snaps ||= {}; S.back ||= {};

const bs = await get('bootstrap-static/');
if (!bs) { console.log('top100: no bootstrap'); process.exit(0); }
const cur = bs.events.find(e => e.is_current);
if (!cur) { console.log('top100: no gameweek in progress yet'); process.exit(0); }
const G = cur.id, fin = !!(cur.finished && cur.data_checked);

// a snapshot's squads were read at its deadline, before the points were in: read them again once that gameweek is final
const staleSnap = () => Object.entries(S.snaps).flatMap(([g0, s]) => { const g = +g0; if (!(g < G || fin)) return []; return (s.ids || []).filter(e => { const x = S.sq[e] && S.sq[e][g]; return x === undefined || (x && !x.f); }).map(e => [e, g]); });
const need = S.back.G !== G || (fin && !S.back.fin) || !S.snaps[G] || staleSnap().length > 0;
let changed = false;
if (need) {
  // the top 100 right now
  const ids = [];
  for (const pg of [1, 2]) {
    const st = await get(`leagues-classic/314/standings/?page_standings=${pg}`);
    (st?.standings?.results || []).forEach(r => { if (ids.length < 100) ids.push(r.entry); });
  }
  if (ids.length >= 90) {
    // squads: every gameweek we do not have yet, and this gameweek again until it is final
    const jobs = [];
    ids.forEach(e => { S.sq[e] ||= {}; for (let g = 1; g <= G; g++) { const x = S.sq[e][g]; if (x === undefined || (g === G && x && !x.f)) jobs.push([e, g]); } });
    { const seen = new Set(jobs.map(j => j.join(':'))); staleSnap().forEach(j => { S.sq[j[0]] ||= {}; if (!seen.has(j.join(':'))) { seen.add(j.join(':')); jobs.push(j); } }); }
    await pool(jobs, 6, async ([e, g]) => {
      const pk = await get(`entry/${e}/event/${g}/picks/`);
      if (!pk) return;
      if (pk.__404 || !pk.picks) { S.sq[e][g] = 0; return; }
      const ps = [...pk.picks].sort((a, b) => a.position - b.position);
      S.sq[e][g] = { c: pk.active_chip || '', k: (ps.find(p => p.is_captain) || {}).element || 0, p: pk.entry_history?.points ?? null, s: ps.map(p => p.element), f: g < G || fin ? 1 : 0 };
    });
    S.back = { G, fin, ids, at: new Date().toISOString() };
    if (!S.snaps[G]) S.snaps[G] = { ids, at: new Date().toISOString() };
    // keep only what some stored set still needs
    const keep = new Set([...ids, ...Object.values(S.snaps).flatMap(s => s.ids)].map(String));
    Object.keys(S.sq).forEach(e => { if (!keep.has(String(e))) delete S.sq[e]; });
    changed = true;
  } else console.log('top100: standings unavailable');
}

// ---- summary for the site ----
const EL = {}; bs.elements.forEach(p => EL[p.id] = p);
const TS = {}; bs.teams.forEach(t => TS[t.id] = t.short_name);
const used = new Set();
const top = (m, k = 0) => Object.entries(m).filter(([, c]) => c > k).sort((a, b) => b[1] - a[1]).map(([el, c]) => { used.add(+el); return [+el, c]; });
const sqAt = (e, g) => { const x = S.sq[e] && S.sq[e][g]; return x && x.s ? x : null; };
const baseBefore = (e, g) => { for (let h = g - 1; h >= 1; h--) { const x = sqAt(e, h); if (!x) return null; if (x.c !== 'freehit') return x; } return null; };
function agg(ids, g) {
  const own = {}, xi = {}, cap = {}, tin = {}, tout = {}, ch = {};
  let n = 0, nt = 0, pts = 0, np = 0, moves = 0;
  ids.forEach(e => {
    const x = sqAt(e, g); if (!x) return; n++;
    x.s.forEach((el, i) => { own[el] = (own[el] || 0) + 1; if (i < 11) xi[el] = (xi[el] || 0) + 1; });
    if (x.k) cap[x.k] = (cap[x.k] || 0) + 1;
    if (x.c) ch[x.c] = (ch[x.c] || 0) + 1;
    if (x.p != null) { pts += x.p; np++; }
    if (x.c === 'freehit' || x.c === 'wildcard') return;
    const b = baseBefore(e, g); if (!b) return; nt++;
    const A = new Set(x.s), B = new Set(b.s);
    x.s.forEach(el => { if (!B.has(el)) { tin[el] = (tin[el] || 0) + 1; moves++; } });
    b.s.forEach(el => { if (!A.has(el)) tout[el] = (tout[el] || 0) + 1; });
  });
  return { n, nt, moves, avg: np ? Math.round(pts / np * 10) / 10 : null, own: top(own), xi: top(xi), cap: top(cap), tin: top(tin), tout: top(tout), ch };
}
const out = { at: new Date().toISOString(), G, fin, back: {}, snap: {}, E: {}, W: {} };
if (S.back.ids) for (let g = 1; g <= S.back.G; g++) out.back[g] = agg(S.back.ids, g);
Object.entries(S.snaps).forEach(([g, s]) => { out.snap[g] = agg(s.ids, +g); });
used.forEach(el => { const p = EL[el]; if (p) { out.E[el] = [p.web_name, TS[p.team], p.element_type]; out.W[el] = +p.selected_by_percent; } });
fs.mkdirSync(OUT.replace(/\/[^/]*$/, ''), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
if (changed) { fs.writeFileSync(STATE, JSON.stringify(S)); fs.writeFileSync(STATE + '.changed', '1'); }
console.log(`top100: GW ${G}${fin ? ' final' : ''}, ${S.back.ids ? S.back.ids.length : 0} managers, ${calls} calls, ${changed ? 'updated' : 'from cache'}, ${Object.keys(out.E).length} players`);
