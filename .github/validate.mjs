// Checks data.json before it goes live. Any failure stops the build, so the site that is up now stays up.
import { readFileSync } from 'node:fs';
const D = JSON.parse(readFileSync(process.argv[2] || '_site/data.json', 'utf8'));
const bad = [], G = D.current, ids = (D.managers || []).map(m => String(m.id));
if (ids.length !== 7) bad.push(`expected 7 coaches, got ${ids.length}`);
if (ids.includes('4222816')) bad.push('excluded entry 4222816 is in the data');
if (!Number.isInteger(G) || G < 1 || G > 38) bad.push(`bad current gameweek: ${G}`);
for (const id of ids) {
  const m = D.m && D.m[id]; if (!m) { bad.push(`no data for ${id}`); continue; }
  for (const k of ['pts', 'tot', 'bench', 'hits', 'orank']) if (!Array.isArray(m[k]) || m[k].length !== G) bad.push(`${id}.${k} has ${m[k] ? m[k].length : 0} entries, expected ${G}`);
  if (!Array.isArray(m.d) || m.d.length !== G) bad.push(`${id}.d has ${m.d ? m.d.length : 0} entries, expected ${G}`);
  for (let i = 1; i < G; i++) if (m.tot[i] !== m.tot[i - 1] + m.pts[i] - m.hits[i]) { bad.push(`${id}: total after GW${i + 1} does not add up`); break; }
}
for (const k of ['avg', 'high']) if (!D.glob || !Array.isArray(D.glob[k]) || D.glob[k].length < G) bad.push(`glob.${k} is short`);
const text = JSON.stringify(D);
for (const w of ['Gal Raz', 'Tom Ran', 'Shay Ran', 'Daniel Benesya', 'Ido Lebzelter', 'Lebzelter', 'Tamir Aronade', 'Gal Hadar', 'Saunders', 'Idikpool'])
  if (new RegExp(`\\b${w}\\b`, 'i').test(text)) bad.push(`a real name is in the data: ${w}`);
if (bad.length) { console.log('VALIDATION FAILED, the site stays as it is:\n- ' + bad.join('\n- ')); process.exit(1); }
console.log(`data.json OK: GW${G}, ${ids.length} coaches`);
