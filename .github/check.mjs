// read-only: prints the current gameweek's official numbers for the 7 coaches, so curated text can be checked
const IDS = [48991, 4223744, 5041766, 8269062, 6101450, 646013, 1482618];
const get = async p => { for (let i = 0; i < 4; i++) { try { const r = await fetch('https://fantasy.premierleague.com/api/' + p, { headers: { 'User-Agent': 'Mozilla/5.0 (psycho-fantasy league recap)' } }); if (r.ok) return await r.json(); } catch (e) { } await new Promise(r => setTimeout(r, 2000 * (i + 1))); } return null; };
const bs = await get('bootstrap-static/'), st = await get('event-status/');
const cur = bs.events.find(e => e.is_current) || {}, g = cur.id;
const out = { at: new Date().toISOString(), g, finished: cur.finished, data_checked: cur.data_checked, status: st, avg: cur.average_entry_score, high: cur.highest_score, e: {}, p: {} };
const live = await get(`event/${g}/live/`), L = {}; (live?.elements || []).forEach(x => L[x.id] = x.stats);
for (const id of IDS) {
  const pk = await get(`entry/${id}/event/${g}/picks/`); if (!pk) continue; const h = pk.entry_history;
  out.e[id] = { pts: h.points, tot: h.total_points, cost: h.event_transfers_cost, bench: h.points_on_bench, rank: h.overall_rank, chip: pk.active_chip, subs: pk.automatic_subs.map(s => [s.element_in, s.element_out]), picks: pk.picks.map(p => [p.element, p.position, p.multiplier]) };
  pk.picks.forEach(p => { const s = L[p.element]; if (s) out.p[p.element] = [s.total_points, s.minutes, s.bonus]; });
}
console.log('CHK64:' + Buffer.from(JSON.stringify(out)).toString('base64'));
