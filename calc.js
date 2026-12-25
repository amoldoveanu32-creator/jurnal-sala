// Calcule și citirea textului din Notes. Fără acces la ecran sau la baza de date.
const pad = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const shiftDay = (key, n) => { const d = toDate(key); d.setDate(d.getDate() + n); return dayKey(d); };
export function num(s) {
  const t = String(s ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/* ---------- Seturi ---------- */
const show = n => String(n).replace('.', ',');
export const pairText = s => `${show(s.w)}x${s.r}`;
export const setText = s => [s, ...s.d].map(pairText).join(' + ');
export const better = (a, b) => !b || a.w > b.w || (a.w === b.w && a.r > b.r);
export const top = sets => sets.reduce((m, s) => better(s, m) ? s : m, null);

const UNIT = '\\s*(?:kg|cred)?\\s*;?\\s*x';
const PAIR = new RegExp(`(\\d+(?:[.,]\\d+)?)${UNIT}\\s*(\\d+)`, 'gi');
const HALF = new RegExp(`^\\D*\\d+(?:[.,]\\d+)?${UNIT}\\s*(?!\\s*\\d)`, 'i'); // „43x” fără repetări
export function parseSet(line) {
  const s = line.replace(/^\s*\d+[.)]\s+/, '').replace(/\([^)]*\)/g, ' ').replace(/\(.*$/, ' ');
  const bw = s.match(/^\s*(?:(\d+)\s*bw\b|bw\s*x?\s*(\d+))/i); // greutatea corpului
  if (bw) return { w: 0, r: Number(bw[1] || bw[2]), d: [] };
  if (HALF.test(s)) return null;
  const p = [...s.matchAll(PAIR)].map(m => ({ w: Number(m[1].replace(',', '.')), r: Number(m[2]) })).filter(x => x.r > 0 && x.r <= 200 && x.w <= 1000);
  return p.length ? { ...p[0], d: p.slice(1) } : null;
}

/* ---------- Nume de exerciții ---------- */
const ALIAS = [[/^inclined? (db|dumb)/, 'Incline DB'], [/^(pec dec|chest fly)/, 'Pec dec'], [/^lat pull ?down/, 'Lat pulldown'], [/^t.?bar/, 'T-bar row'], [/^[cv]lose grip/, 'Close grip row'],
  [/^lateral raise/, 'Lateral raise'], [/^(bic\w+ )?preacher/, 'Preacher one arm'], [/^shoulder press/, 'Shoulder press'], [/^hammer.*sfoara/, 'Hammer cu sfoara'], [/^hammer/, 'Hammer curls'], [/^weighted pull ?ups?/, 'Weighted pull ups'],
  [/^leg extension.*one leg/, 'Leg extension one leg'], [/^leg extension/, 'Leg extension'], [/^leg curl+ prone/, 'Leg curl prone'], [/^leg curl/, 'Leg curl'], [/^adduct/, 'Adductors'], [/^indreptari/, 'Îndreptări'],
  [/^leg press/, 'Leg press'], [/^ab mic/, 'Ab mic'], [/^ab mare/, 'Ab mare'], [/^rear delts?/, 'Rear delt fly'], [/^triceps? pushdown.*one arm/, 'Tricep pushdown one arm'], [/^triceps? pushdown/, 'Tricep pushdown'],
  [/^(triceps? )?overhead extension.*bara/, 'Tricep overhead cu bara'], [/^(triceps? )?overhead extension/, 'Tricep overhead extension'], [/^dips/, 'Dips'], [/^(ab|abdominal|total) (total|abdominal)/, 'Ab total'], [/^obliques/, 'Obliques'], [/^v bar pus/, 'V bar pushdown'], [/^(rope tricep pushdown|pushdown la sfoara)/, 'Rope pushdown'], [/^bench/, 'Bench press']];
const known = s => ALIAS.find(([re]) => re.test(plain(s)));
export function canon(name) {
  const g = name.match(/\((\p{Lu}\p{L}+)\)\s*$/u), gym = g ? ` (${g[1]})` : ''; // „Pec dec (Sala2)”: aparatele altei săli
  const n = name.replace(/\([^)]*\)?/g, ' ').replace(/\d+\s*kg\s*bw/i, ' ').replace(/\bnivel(ul)?\s*\d+/i, ' ').replace(/\s+/g, ' ').trim();
  return n ? (known(n)?.[1] || n[0].toUpperCase() + n.slice(1)) + gym : '';
}

/* ---------- Text ---------- */
const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const MON = { ian: 1, feb: 2, mar: 3, apr: 4, mai: 5, iun: 6, iul: 7, aug: 8, sep: 9, oct: 10, noi: 11, nov: 11, dec: 12 };
const DATE = /(\d{1,2})\s*m?(ian|feb|mar|apr|mai|iun|iul|aug|sep|oct|noi|nov|dec)[a-z]*\.?(?:\s+(\d{4}))?/i;
function header(line, today) { // „upper 22 decembrie”, „2 iulie joi full body”, „Full body 3 ianuarie 2027”
  const t = plain(line), m = t.match(DATE); if (!m) return null;
  const type = t.match(/(upper|lower)/), day = /\b(luni|marti|miercuri|joi|vineri|sambata|duminica)/.test(t);
  if (!type && !m[3] && !day) return null;
  const full = line.normalize('NFC').replace(DATE, ' ').replace(/(luni|mar[tțţ]i|miercuri|joi|vineri|s[aâ]mb[aă]t[aă]|duminic[aă])/i, ' ').replace(/\s+/g, ' ').trim();
  let y = Number(m[3]) || Number(today.slice(0, 4));
  const at = yy => `${yy}-${pad(MON[m[2]])}-${pad(m[1])}`;
  if (!m[3] && at(y) > today) y--;
  const date = at(y);
  if (dayKey(toDate(date)) !== date) return null; // 31 februarie
  if (!type && (!full || /rest\b/.test(t))) return { rest: true };
  return { date, type: type ? type[1][0].toUpperCase() + type[1].slice(1) : full[0].toUpperCase() + full.slice(1), text: t };
}
export function parseNotes(text, today = dayKey()) {
  const sessions = [], suspect = [], notes = {}; let cur = null, ex = null, before = 0, gym = '', started = false;
  const other = text.match(/(\p{L}{3,}) gym\b/iu)?.[1]; // „upper Nume gym” spune cum se cheamă cealaltă sală
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^#+\s*/, ''); if (!line) continue;
    const bullet = /^[•*-]\s*/.test(line), body = line.replace(/^[•*-]\s*/, ''), set = parseSet(line);
    const h = !bullet && !set && header(line, today);
    if (h) {
      started = true; ex = null; gym = other && !h.rest && h.text.includes(plain(other)) ? ` (${other[0].toUpperCase()}${other.slice(1).toLowerCase()})` : ''; cur = h.rest ? null : { date: h.date, type: h.type, ex: [] };
      if (cur) sessions.push(cur);
      continue;
    }
    if (!cur) { if (set && !started) before++; continue; }
    const bw = body.match(/(\d{2,3}(?:[.,]\d+)?)\s*kg\s*bw/i); if (bw) cur.bw = num(bw[1]);
    if (set) { ex?.sets.push(set); continue; }
    if ((bullet && /[a-zăâîșț]/i.test(body)) || known(body)) {
      const name = canon(body + gym); if (!name) continue; // la altă sală sunt alte aparate
      const lv = body.match(/nivel(?:ul)?\s*(\d+)/i); if (lv) notes[name] = `Nivelul ${lv[1]}`; // cum reglezi aparatul
      ex = cur.ex.find(e => e.name === name); if (!ex) cur.ex.push(ex = { name, sets: [] });
    }
  }
  // O greutate mult peste tot restul (675 în loc de 67.5) e greșeală de scris: nu intră în recorduri.
  const all = new Map();
  for (const s of sessions) for (const e of s.ex) for (const x of e.sets) all.set(e.name, (all.get(e.name) || []).concat(x.w));
  for (const s of sessions) {
    for (const e of s.ex) {
      const w = [...all.get(e.name) || []].sort((a, b) => a - b), limit = w.length < 5 ? Infinity : 1.5 * w[Math.floor((w.length - 1) * 0.9)] || Infinity;
      e.sets = e.sets.filter(x => {
        const bad = x.w > limit, drops = x.d.filter(d => d.w > limit);
        if (bad || drops.length) suspect.push({ date: s.date, name: e.name, text: setText(x) });
        x.d = x.d.filter(d => d.w <= limit); return !bad;
      });
    }
    s.ex = s.ex.filter(e => e.sets.length);
  }
  return { sessions: sessions.filter(s => s.ex.length), suspect, before, notes };
}
export function toText(s) {
  const d = toDate(s.date);
  return `${s.type} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}\n` + s.ex.filter(e => e.sets.length).map(e =>
    `• ${e.name}${e.name === 'Weighted pull ups' && s.bw ? ` ${s.bw}kg bw` : ''}\n` + e.sets.map((x, i) => `${i + 1}. ${[x, ...x.d].map(p => `${p.w}x${p.r}`).join(' plus ')}`).join('\n')).join('\n') + '\n';
}

/* ---------- Progres ---------- */
export const order = (a, b) => a.date.localeCompare(b.date) || a.ts - b.ts;
export const historyOf = (sessions, name, skip) => sessions.filter(s => s.id !== skip).sort(order)
  .flatMap(s => { const e = s.ex.find(x => x.name === name && x.sets.length); return e ? [{ date: s.date, sets: e.sets, top: top(e.sets) }] : []; });
export function best(hist) { return top(hist.map(h => h.top)); }
// Record: mai multe kilograme ca oricând sau mai multe repetări ca oricând la greutatea aia (ori la una mai mare).
export const isRecord = (p, before) => before.length > 0 && !before.some(q => q.w >= p.w && q.r >= p.r);
export const recordKind = (p, before) => p.w > Math.max(...before.map(q => q.w)) ? 'greutate' : 'repetări';
export function withRecords(hist) { // la fiecare antrenament, seturile care au fost record atunci
  const before = [];
  return hist.map(h => {
    const old = [...before], records = h.sets.filter((s, i) => isRecord(s, [...old, ...h.sets.slice(0, i)]) && old.length);
    before.push(...h.sets); return { ...h, records };
  });
}
export function stalled(hist) { // antrenamente la rând fără record
  const i = withRecords(hist).findLastIndex(h => h.records.length);
  return hist.length - Math.max(i, 0) - 1;
}
export function bestReps(hist) { // cele mai multe repetări la fiecare greutate, fără cele depășite la una mai mare
  const all = hist.flatMap(h => h.sets);
  return all.filter((s, i) => !all.some((q, j) => j !== i && q.w >= s.w && q.r >= s.r && (q.w > s.w || q.r > s.r || j < i))).sort((x, y) => y.w - x.w);
}
export function hint(hist) {
  if (!hist.length) return '';
  const t = hist.at(-1).top;
  if (!t.w) return `Țintește ${t.r + 1} repetări.`;
  const used = [...new Set(hist.flatMap(h => h.sets.map(s => s.w)))].sort((a, b) => a - b), i = used.indexOf(t.w);
  const next = used[i + 1] ?? (i > 0 ? Math.round((2 * t.w - used[i - 1]) * 10) / 10 : null);
  return t.r >= 10 && next ? `Ai făcut ${t.r} repetări la ${show(t.w)} kg. Încearcă ${show(next)} kg.` : `Țintește ${show(t.w)}x${t.r + 1}.`;
}
export function stepWeight(hist, w, dir) { // sare la următoarea greutate folosită la aparatul ăsta
  const used = [...new Set(hist.flatMap(h => h.sets.flatMap(s => [s.w, ...s.d.map(d => d.w)])))].sort((a, b) => a - b);
  const next = dir > 0 ? used.find(x => x > w) : used.filter(x => x < w).at(-1);
  return next ?? Math.max(0, Math.round((w + dir * 2.5) * 10) / 10);
}
// Toate antrenamentele stau într-un singur fișier: primul îl creează, următoarele se adaugă la sfârșit.
export function obsidianUrl(s, { folder, vault }) {
  const text = toText(s), again = s.obs && s.obs !== text; // corectat după ce fusese deja salvat
  const content = '## ' + (again ? text.replace('\n', ' (corectat)\n') : text);
  const q = { ...(vault && { vault }), file: `${folder ? folder + '/' : ''}Antrenamente`, content, append: 'true' };
  return 'obsidian://new?' + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}
