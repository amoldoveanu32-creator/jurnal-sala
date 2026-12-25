import * as C from './calc.js';
import * as db from './db.js';

const $ = s => document.querySelector(s);
const view = $('#view'), sheet = $('#sheet');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const val = n => String(n ?? '').replace('.', ',');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const many = (n, one, more) => n === 1 ? `Un ${one}` : `${n} ${n % 100 > 19 || (n && n % 100 === 0) ? 'de ' : ''}${more}`;

// sid: antrenamentul deschis; open: exercițiul desfășurat; draft: valorile din câmpurile de set
const S = { tab: 'train', sid: null, open: null, draft: null, q: '', limit: 30 };
const OBS = { folder: "raw-sources", vault: "" };
let sessions = [], plans = {}, notes = {}, obs = OBS, act = {};

async function load() {
  sessions = await db.all('sessions');
  const kv = await db.all('kv'), group = p => Object.fromEntries(kv.filter(x => x.id.startsWith(p)).map(x => [x.id.slice(p.length), x.value]));
  plans = group('plan:'); notes = group('note:'); obs = kv.find(x => x.id === 'obsidian')?.value || OBS;
}
const cur = () => sessions.find(s => s.id === S.sid);
const lastOf = type => sessions.filter(s => s.type === type).sort(C.order).at(-1);
// La editarea unui antrenament vechi, „data trecută” e cea dinaintea lui.
const past = (name, s) => C.historyOf(sessions.filter(x => x.id !== s.id && C.order(x, s) < 0), name);
const names = () => [...new Set(sessions.slice().sort(C.order).reverse().flatMap(s => s.ex.map(e => e.name)))];
const save = async s => { try { await db.put('sessions', s); return true; } catch { toast('Nu am putut salva pe dispozitiv.'); return false; } };
function dayName(key, long) {
  const today = C.dayKey();
  if (key === today) return 'Azi';
  if (key === C.shiftDay(today, -1)) return 'Ieri';
  const o = { weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short' };
  if (key.slice(0, 4) !== today.slice(0, 4)) o.year = 'numeric';
  const s = C.toDate(key).toLocaleDateString('ro-RO', o);
  return s[0].toUpperCase() + s.slice(1);
}
const setsText = sets => sets.map(C.setText).join(' · ');

let toastTimer;
function toast(msg, label, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${label ? `<button>${esc(label)}</button>` : ''}`;
  if (label) t.querySelector('button').onclick = () => { t.className = ''; fn(); };
  t.className = 'on'; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, label ? 6000 : 2800);
}

/* ---------- Antrenament ---------- */
function startView() {
  const types = [...new Set(['Upper', 'Lower', ...sessions.map(s => s.type)])].map(t => [t, lastOf(t)])
    .filter(([t, l]) => ['Upper', 'Lower'].includes(t) || l.date > C.shiftDay(C.dayKey(), -60)).sort((a, b) => (a[1]?.date || '').localeCompare(b[1]?.date || ''));
  const week = new Set(sessions.filter(s => s.date > C.shiftDay(C.dayKey(), -7) && s.date <= C.dayKey()).map(s => s.date)).size;
  return `<div class="stack"><h1>Ce faci azi?</h1>
    ${types.map(([t, l], i) => `<button class="btn${i ? ' alt' : ''}" data-act="start" data-type="${esc(t)}">${esc(t)}<small>${l ? `Ultima dată: ${dayName(l.date).toLowerCase()}` : 'Încă neînceput'}</small></button>`).join('')}
    <button class="link" data-act="startother">Alt fel de antrenament</button>
    ${sessions.length ? `<p class="dim">${week ? `${many(week, 'zi de antrenament', 'zile de antrenament').replace('Un ', 'O ')} în ultimele 7 zile.` : 'Niciun antrenament în ultimele 7 zile.'}</p>`
      : `<section class="panel stack"><h2>Ai jurnalul în Notes?</h2><p class="dim">Copiază tot textul și lipește-l aici. Aplicația îl citește așa cum l-ai scris.</p><button class="btn alt" data-act="import">Lipește din Notes</button></section>`}</div>`;
}
function prefill(s, e) {
  const last = past(e.name, s).at(-1)?.sets, n = e.sets.length;
  const from = last?.[n] || (n ? e.sets[n - 1] : last?.at(-1));
  S.draft = { w: from?.w ?? 0, r: from?.r ?? 10 };
}
function exCard(s, e) {
  const h = past(e.name, s), last = h.at(-1), open = S.open === e.name, n = e.sets.length;
  const body = () => {
    const still = C.stalled(h), id = `data-name="${esc(e.name)}"`;
    return `<div class="exbody">${notes[e.name] ? `<p class="small">${esc(notes[e.name])}</p>` : ''}${last ? `<p><span class="dim small">${dayName(last.date)}: </span><b>${setsText(last.sets)}</b></p><p class="go">${C.hint(h)}${still >= 4 ? ` <span class="dim small">Fără record de ${still} antrenamente.</span>` : ''}</p>` : '<p class="dim small">Prima dată la exercițiul ăsta.</p>'}
      ${n ? `<div class="sets">${e.sets.map((x, i) => `<button data-act="editset" data-i="${i}" ${id} aria-label="Modifică setul ${i + 1}: ${C.setText(x)}">${C.setText(x)}</button>`).join('')}</div>` : ''}
      ${last ? `<div class="two ref"><div><span>Setul ${n + 1}, ultima dată</span><b>${last.sets[n] ? C.setText(last.sets[n]) : "nu l-ai făcut"}</b></div><div><span>Maxim</span><b class="go">${C.pairText(C.top([C.best(h), ...e.sets]))}</b></div></div>` : ""}
      <div class="two"><div class="lab"><label for="dw">Kilograme</label><div class="step"><button data-act="w" data-d="-1" aria-label="Mai puține kilograme">−</button><input id="dw" inputmode="decimal" autocomplete="off" value="${val(S.draft.w)}"><button data-act="w" data-d="1" aria-label="Mai multe kilograme">+</button></div></div>
        <div class="lab"><label for="dr">Repetări</label><div class="step"><button data-act="r" data-d="-1" aria-label="Mai puține repetări">−</button><input id="dr" inputmode="numeric" autocomplete="off" value="${val(S.draft.r)}"><button data-act="r" data-d="1" aria-label="Mai multe repetări">+</button></div></div></div>
      <button class="btn" data-act="addset">Salvează setul ${n + 1}</button>
      ${n ? '<button class="btn alt" data-act="adddrop">Adaugă ca drop set la ultimul</button>' : ''}
      <div class="tools"><button class="link" data-act="detail" ${id}>Progres</button><button class="link" data-act="note" ${id}>Notă</button><button class="link" data-act="up" ${id}>Mută sus</button><button class="link bad" data-act="dropex" ${id}>Scoate</button></div></div>`;
  };
  return `<section class="ex"><button class="exhead" data-act="toggle" data-name="${esc(e.name)}" aria-expanded="${open}"><span><b>${esc(e.name)}</b>${open ? '' : `<small>${n ? setsText(e.sets) : last ? `Data trecută: ${setsText(last.sets)}` : 'Nou'}</small>`}</span><span class="count${n ? ' on' : ''}">${n}</span></button>${open ? body() : ''}</section>`;
}
function sessionView(s) {
  return `<div class="stack"><div class="row"><div><h1>${esc(s.type)}</h1><button class="link" data-act="menu" style="padding:0" aria-label="Schimbă data: ${dayName(s.date, true)}">${dayName(s.date, true)}</button><span class="dim small">${s.done ? '' : '<span id="rest"></span>'}</span></div><button class="dots" data-act="menu" aria-label="Opțiuni">⋮</button></div>
    ${s.ex.map(e => exCard(s, e)).join('')}
    <button class="btn alt" data-act="addex">Adaugă un exercițiu</button>
    ${!s.done && s.ex.some(e => e.sets.length) ? `<a class="btn" data-act="finish" href="${esc(C.obsidianUrl(s, obs))}">Termină antrenamentul<small>Se salvează și în Obsidian</small></a>` : `<button class="btn" data-act="finish">${s.done ? 'Gata' : 'Termină antrenamentul'}</button>`}</div>`;
}
function start(type) {
  const last = lastOf(type), plan = plans[type], list = plan && (!last || plan.date >= last.date) ? plan.names : last?.ex.map(e => e.name) || [];
  const s = { id: uid(), ts: Date.now(), date: C.dayKey(), type, done: false, ex: list.map(name => ({ name, sets: [] })) };
  sessions.push(s); S.sid = s.id; S.open = s.ex[0]?.name || null; if (S.open) prefill(s, s.ex[0]);
  save(s); render(); scrollTo(0, 0); if (!s.ex.length) addExSheet();
}
const readDraft = () => {
  const w = C.num($('#dw').value || '0'), r = C.num($('#dr').value);
  if (w === null || w > 1000 || !Number.isInteger(r) || r < 1 || r > 200) { toast('Verifică kilogramele și repetările.'); return null; }
  return { w, r };
};
async function addSet(drop) {
  const s = cur(), e = s.ex.find(x => x.name === S.open), p = readDraft(); if (!p) return;
  const before = past(e.name, s).flatMap(h => h.sets), record = !drop && before.length && C.isRecord(p, [...before, ...e.sets]) ? C.recordKind(p, [...before, ...e.sets]) : '';
  if (drop) e.sets.at(-1).d.push(p); else e.sets.push({ ...p, d: [] });
  if (!s.done) s.last = Date.now();
  if (!await save(s)) { if (drop) e.sets.at(-1).d.pop(); else e.sets.pop(); return; }
  prefill(s, e); render();
  if (record) toast(`Record de ${record} la ${e.name}: ${C.pairText(p)}!`);
}

// Încheie antrenamentul și ține minte ordinea exercițiilor pentru data viitoare.
async function complete(s) {
  const was = s.ex, first = !s.done;
  s.ex = was.filter(e => e.sets.length); s.done = true;
  if (!await save(s)) { s.ex = was; s.done = !first; return false; }
  if (first) { plans[s.type] = { date: s.date, names: was.map(e => e.name) }; try { await db.put('kv', { id: 'plan:' + s.type, value: plans[s.type] }); } catch { /* ordinea se ia atunci din ultimul antrenament */ } }
  return true;
}
// Uitat deschis: după 4 ore fără niciun set se încheie singur, cu data lui.
async function closeOld() {
  let n = 0;
  for (const s of sessions.filter(x => !x.done && Date.now() - (x.last || x.ts) > 4 * 3600000)) {
    if (s.ex.some(e => e.sets.length)) { if (!await complete(s)) continue; }
    else { try { await db.del('sessions', s.id); } catch { continue; } sessions = sessions.filter(x => x.id !== s.id); }
    if (S.sid === s.id) { S.sid = null; S.open = null; if (sheet.open) closeSheet(); }
    n++;
  }
  return n;
}

/* ---------- Istoric, progres, date ---------- */
function historyView() {
  const list = sessions.slice().sort(C.order).reverse();
  if (!list.length) return '<div class="stack"><h1>Istoric</h1><p class="dim">Antrenamentele apar aici după primul set salvat.</p></div>';
  return `<div class="stack"><h1>Istoric</h1><div class="panel list">${list.slice(0, S.limit).map(s => {
    const n = s.ex.reduce((a, e) => a + e.sets.length, 0);
    return `<button class="item" data-act="opensession" data-id="${esc(s.id)}"><span><b>${esc(s.type)}</b> · ${dayName(s.date)}<small>${s.ex.filter(e => e.sets.length).slice(0, 3).map(e => `${esc(e.name)} ${C.pairText(C.top(e.sets))}`).join(' · ') || 'Fără seturi'}</small></span><span class="dim small" style="white-space:nowrap">${many(n, 'set', 'seturi').replace('Un ', '1 ')}</span></button>`;
  }).join('')}</div>${list.length > S.limit ? '<button class="btn alt" data-act="more">Arată mai vechi</button>' : ''}</div>`;
}
function line(h, w, ht, padX, padY) {
  const v = h.map(x => x.top.w || x.top.r), lo = Math.min(...v), hi = Math.max(...v);
  const pt = v.map((y, i) => [padX + (h.length > 1 ? i / (h.length - 1) : .5) * (w - 2 * padX), ht - padY - (hi > lo ? (y - lo) / (hi - lo) : .5) * (ht - 2 * padY)].map(n => n.toFixed(1)));
  return { lo, hi, pt, svg: `<polyline points="${pt.map(p => p.join()).join(' ')}" fill="none" stroke="var(--go)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${pt.at(-1)[0]}" cy="${pt.at(-1)[1]}" r="4" fill="var(--go)"/>` };
}
function progressView() {
  const q = C.plain(S.q), list = names().filter(n => C.plain(n).includes(q)).map(n => [n, C.historyOf(sessions, n)]).filter(x => x[1].length);
  const body = list.map(([n, h]) => { const k = h.slice(-20); return `<button class="item" data-act="detail" data-name="${esc(n)}"><span><b>${esc(n)}</b><small>Maxim ${C.pairText(C.best(h))} · ${dayName(h.at(-1).date).toLowerCase()}</small></span><svg width="84" height="36" viewBox="0 0 84 36" aria-hidden="true">${line(k, 84, 36, 6, 6).svg}</svg></button>`; }).join('');
  return `<div class="stack"><h1>Progres</h1>${sessions.length ? `<input type="search" id="pq" placeholder="Caută un exercițiu" aria-label="Caută un exercițiu" value="${esc(S.q)}"><div class="panel list" id="pl">${body || '<p class="dim">Niciun exercițiu cu numele ăsta.</p>'}</div>` : '<p class="dim">Graficele apar după primul antrenament.</p>'}</div>`;
}
const PERIODS = [['1 lună', 31], ['3 luni', 92], ['Tot', 0]];
function detailSheet(name, days = 0) {
  const all = C.historyOf(sessions, name), h = days ? all.filter(x => x.date > C.shiftDay(C.dayKey(), -days)) : all;
  if (!all.length) return openSheet(`${head(name)}<p class="dim">Încă nu ai niciun set la exercițiul ăsta.</p>`);
  const bw = all.every(x => !x.top.w), unit = bw ? 'rep.' : 'kg', best = C.best(all), when = all.find(x => x.top.w === best.w && x.top.r === best.r);
  let chart = '<p class="dim">Niciun antrenament în perioada asta.</p>';
  if (h.length) {
    const g = line(h, 340, 180, 14, 30), a = h[0].top, z = h.at(-1).top;
    chart = `<svg class="chart" viewBox="0 0 340 180" role="img" aria-label="Cea mai bună greutate pe antrenament, de la ${val(g.lo)} la ${val(g.hi)} ${unit}"><line x1="14" x2="326" y1="30" y2="30" stroke="var(--line)"/><line x1="14" x2="326" y1="150" y2="150" stroke="var(--line)"/>${g.svg}
      <text x="14" y="22">${val(g.hi)} ${unit}</text>${g.hi > g.lo ? `<text x="326" y="144" text-anchor="end">${val(g.lo)} ${unit}</text>` : ''}<text x="14" y="172">${dayName(h[0].date)}</text>${h.length > 1 ? `<text x="326" y="172" text-anchor="end">${dayName(h.at(-1).date)}</text>` : ''}</svg>
      ${!bw && a.w && h.length > 1 ? `<p class="dim">De la ${C.pairText(a)} la ${C.pairText(z)}${z.w !== a.w ? `: <b class="${z.w > a.w ? 'ok' : 'bad'}">${z.w > a.w ? '+' : '−'}${val(Math.abs(Math.round((z.w - a.w) * 10) / 10))} kg</b>` : ''}</p>` : ''}`;
  }
  openSheet(`${head(name)}<p>Greutate maximă: <b class="go">${C.pairText(best)}</b> <span class="dim">· ${dayName(when.date).toLowerCase()}</span></p>${bw ? "" : `<p class="dim">Cele mai multe repetări: <b style="color:var(--ink)">${C.bestReps(all).slice(0, 5).map(C.pairText).join(" · ")}</b></p>`}${chart}
    <div class="two" style="grid-template-columns:repeat(3,1fr)">${PERIODS.map(([l, d]) => `<button class="btn${d === days ? '' : ' alt'}" data-act="period" data-d="${d}" aria-pressed="${d === days}">${l}</button>`).join('')}</div>
    <div class="list">${C.withRecords(all).slice(-12).reverse().map(x => `<div class="item"><span>${dayName(x.date)}${x.records.length ? `<small class="go">Record ${x.records.map(C.pairText).join(" · ")}</small>` : ""}</span><b style="white-space:normal;text-align:right">${setsText(x.sets)}</b></div>`).join('')}</div>`,
    { period: b => detailSheet(name, Number(b.dataset.d)) });
}

/* ---------- Obsidian ---------- */
// Un site nu poate scrie singur într-un folder: linkul deschide Obsidian, care adaugă antrenamentul în fișier.
const unsent = () => sessions.filter(s => s.done && s.obs !== C.toText(s)).sort(C.order); // nesalvate sau corectate după salvare
const obsLink = (s, text, cls = 'btn') => `<a class="${cls}" data-act="sent" data-id="${esc(s.id)}" href="${esc(C.obsidianUrl(s, obs))}">${esc(text)}</a>`;
const obsPanel = () => {
  const list = unsent();
  return `<section class="panel stack"><h2>Obsidian</h2>${list.length ? `<p class="dim">${many(list.length, 'antrenament nesalvat', 'antrenamente nesalvate')} în Obsidian.</p>${obsLink(list[0], `${list[0].obs ? 'Adaugă corectat' : 'Salvează'} ${list[0].type}, ${dayName(list[0].date).toLowerCase()}`)}` : `<p class="dim">${sessions.length ? 'Toate antrenamentele sunt trimise.' : '„Termină antrenamentul” îl adaugă și în fișierul din Obsidian.'}</p>`}
    <p class="dim small">Fișier: ${esc((obs.folder ? obs.folder + '/' : '') + 'Antrenamente')}${obs.vault ? ` · Vault: ${esc(obs.vault)}` : ''}</p><button class="link" data-act="obsset">Schimbă folderul</button></section>`;
};
const dataView = () => `<div class="stack"><h1>Date</h1>
  <section class="panel stack"><h2>Din Notes</h2><p class="dim">Lipește antrenamentele scrise în Notes. Se adaugă doar cele care lipsesc.</p><button class="btn alt" data-act="import">Lipește din Notes</button></section>
  ${obsPanel()}
  <section class="panel stack"><h2>Ca text</h2><p class="dim">Copiază ${many(sessions.length, 'antrenament', 'antrenamente').toLowerCase()} ca text.</p><button class="btn alt" data-act="copyall" ${sessions.length ? '' : 'disabled'}>Copiază tot jurnalul</button></section>
  <section class="panel stack"><h2>Copie de siguranță</h2><p class="dim">Jurnalul există doar pe telefonul ăsta. Salvează din când în când un fișier.</p><div class="two"><button class="btn alt" data-act="export">Exportă</button><label class="btn alt file">Importă<input type="file" id="imp" accept="application/json,.json"></label></div></section></div>`;

function render() {
  const s = cur() || (S.tab === 'train' ? sessions.find(x => !x.done) : null);
  if (S.tab === 'train' && s) { if (S.sid !== s.id) { S.sid = s.id; S.open = null; } }
  view.innerHTML = S.tab === 'train' ? (s ? sessionView(s) : startView()) : S.tab === 'history' ? historyView() : S.tab === 'progress' ? progressView() : dataView();
  document.querySelectorAll('nav button').forEach(b => b.dataset.tab === S.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  tick();
}
function tick() { // pauza de la ultimul set
  const el = $('#rest'), s = cur(); if (!el || !s?.last) return;
  const sec = Math.floor((Date.now() - s.last) / 1000);
  el.textContent = sec < 1800 ? ` · pauză ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : '';
}
setInterval(tick, 1000);

/* ---------- Foi ---------- */
function openSheet(html, actions = {}) {
  act = actions; sheet.innerHTML = `<div class="sheet">${html}</div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
const clean = () => { act = {}; sheet.innerHTML = ''; };
const closeSheet = () => { sheet.close(); clean(); };
sheet.addEventListener('close', () => { if (!sheet.open) clean(); });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
const head = t => `<div class="row"><h2>${esc(t)}</h2><button class="link" data-act="close">Închide</button></div>`;

function editSetSheet(name, i) {
  const s = cur(), e = s.ex.find(x => x.name === name), old = e.sets[i];
  openSheet(`${head(`${name} · setul ${i + 1}`)}<form id="ef" class="stack"><label>Kilograme x repetări, cu drop set după plus<input id="ei" autocomplete="off" autocapitalize="off" value="${C.setText(old)}"></label><button class="btn">Salvează</button></form><button class="link bad" data-act="delset">Șterge setul</button>`, {
    delset: async () => {
      e.sets.splice(i, 1); if (!await save(s)) { e.sets.splice(i, 0, old); return; }
      closeSheet(); prefill(s, e); render(); toast('Set șters.', 'Anulează', async () => { e.sets.splice(i, 0, old); await save(s); render(); });
    } });
  $('#ef').onsubmit = async ev => {
    ev.preventDefault();
    const x = C.parseSet($('#ei').value); if (!x) return toast('Scrie, de exemplu, 36x8 + 30x3.');
    e.sets[i] = x; if (!await save(s)) { e.sets[i] = old; return; }
    closeSheet(); prefill(s, e); render();
  };
}
function addExSheet() {
  const s = cur(), have = new Set(s.ex.map(e => e.name)), list = names().filter(n => !have.has(n));
  const add = async name => {
    if (!have.has(name)) { s.ex.push({ name, sets: [] }); if (!await save(s)) { s.ex.pop(); return; } }
    S.open = name; prefill(s, s.ex.find(e => e.name === name)); closeSheet(); render(); document.querySelector('[aria-expanded=true]')?.scrollIntoView({ block: 'center' });
  };
  openSheet(`${head('Adaugă un exercițiu')}<form id="af" class="stack"><input id="an" placeholder="Caută sau scrie un nume nou" aria-label="Numele exercițiului" maxlength="60" autocomplete="off"><div id="al" class="list"></div></form>`, { pickex: b => add(b.dataset.name) });
  const show = () => {
    const t = $('#an').value.trim(), hit = list.filter(n => C.plain(n).includes(C.plain(t)));
    const own = t && ![...have, ...list].some(n => C.plain(n) === C.plain(t));
    $('#al').innerHTML = (own ? `<button type="button" class="item link" data-act="pickex" data-name="${esc(C.canon(t))}">Adaugă „${esc(C.canon(t))}”</button>` : '') + hit.slice(0, 30).map(n => `<button type="button" class="item" data-act="pickex" data-name="${esc(n)}">${esc(n)}</button>`).join('') || '<p class="dim small">Scrie numele primului exercițiu.</p>';
  };
  $('#an').oninput = show; show();
  $('#af').onsubmit = e => { e.preventDefault(); const t = $('#an').value.trim(); if (t) add(C.canon(t)); };
}
const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { openSheet(`${head('Copiază textul')}<textarea rows="12" readonly>${esc(text)}</textarea>`); } };
function menuSheet() {
  const s = cur();
  openSheet(`${head(`${s.type} · ${dayName(s.date)}`)}<label>Data<input type="date" id="md" value="${s.date}" max="${C.dayKey()}"></label>${s.done ? obsLink(s, 'Salvează în Obsidian', 'btn alt') : ''}<button class="btn alt" data-act="copyone">Copiază ca text</button><button class="btn alt bad" data-act="delsession">Șterge antrenamentul</button>`, {
    copyone: () => { closeSheet(); copy(C.toText(s), 'Antrenament copiat.'); },
    delsession: async () => {
      try { await db.del('sessions', s.id); } catch { return toast('Nu am putut șterge.'); }
      sessions = sessions.filter(x => x.id !== s.id); S.sid = null; closeSheet(); render(); scrollTo(0, 0);
      toast('Antrenament șters.', 'Anulează', async () => { if (await save(s)) { sessions.push(s); render(); } });
    } });
  $('#md').onchange = async e => { if (!e.target.value) return; const old = s.date; s.date = e.target.value; if (!await save(s)) s.date = old; closeSheet(); render(); };
}
function importSheet() {
  let r, fresh = [];
  openSheet(`${head('Lipește din Notes')}<p class="dim small">Fiecare antrenament începe cu un rând ca „upper 22 decembrie”, apoi exercițiile și seturile. Lipește tot textul deodată.</p>
    <form id="nf" class="stack"><textarea id="nt" rows="8" aria-label="Textul din Notes" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><div id="ni" class="stack small" aria-live="polite"></div><button class="btn" id="no" disabled>Adaugă</button></form>`);
  $('#nt').oninput = () => {
    r = C.parseNotes($('#nt').value); const seen = new Set(sessions.map(s => s.date + s.type)); fresh = [];
    for (const s of r.sessions) if (!seen.has(s.date + s.type)) { seen.add(s.date + s.type); fresh.push(s); }
    const d = fresh.map(s => s.date).sort(), known = r.sessions.length - fresh.length;
    $('#ni').innerHTML = !$('#nt').value.trim() ? '' : (fresh.length ? `<p><b>${many(fresh.length, 'antrenament nou', 'antrenamente noi')}</b>, ${d.length > 1 ? `din ${dayName(d[0]).toLowerCase()} până ${dayName(d.at(-1)).toLowerCase()}` : dayName(d[0]).toLowerCase()}</p>` : r.sessions.length ? '' : '<p class="bad">Nu am găsit niciun antrenament. Verifică dacă ai rânduri ca „lower 21 decembrie”.</p>')
      + (known ? `<p class="dim">${many(known, 'antrenament e deja aici', 'antrenamente sunt deja aici')} și rămâne neschimbat${known > 1 ? 'e' : ''}.</p>`.replace('și rămâne neschimbate', 'și rămân neschimbate') : '')
      + (r.before ? `<p class="dim">Seturile de la început nu au o dată deasupra, așa că nu intră. Scrie deasupra lor, de exemplu, „upper 7 septembrie”.</p>` : '')
      + (r.suspect.length ? `<div><p>Par greșeli de scris. Greutățile greșite nu intră:</p>${r.suspect.map(x => `<p class="dim">${dayName(x.date)}, ${esc(x.name)}: ${x.text}</p>`).join('')}</div>` : '');
    $('#no').disabled = !fresh.length;
  };
  $('#nf').onsubmit = async ev => {
    ev.preventDefault(); if (!fresh.length) return;
    const add = fresh.map((s, i) => ({ id: uid() + i, ts: C.toDate(s.date).getTime() + i, done: true, ...s, obs: C.toText(s) })); // vin din notele tale, deci nu le mai trimit fresh = [];
    const lv = Object.entries(r.notes).filter(([n]) => !(n in notes));
    try { await db.putAll('sessions', add); await db.putAll('kv', lv.map(([n, value]) => ({ id: 'note:' + n, value }))); } catch { return toast('Nu am putut salva pe dispozitiv.'); }
    Object.assign(notes, Object.fromEntries(lv)); sessions = sessions.concat(add); closeSheet(); render();
    toast(`${many(add.length, 'antrenament adăugat', 'antrenamente adăugate')}.`, 'Anulează', async () => { const ids = new Set(add.map(s => s.id)); await db.delAll('sessions', [...ids]); sessions = sessions.filter(s => !ids.has(s.id)); render(); });
  };
}

/* ---------- Evenimente ---------- */
const syncDraft = () => { S.draft = { w: C.num($('#dw').value || '0') ?? 0, r: C.num($('#dr').value) ?? 0 }; };
const base = {
  start: b => start(b.dataset.type),
  startother: () => {
    openSheet(`${head('Alt fel de antrenament')}<form id="tf" class="stack"><label>Nume<input id="tn" maxlength="30" autocomplete="off" placeholder="de exemplu: Full body"></label><button class="btn">Începe</button></form>`);
    $('#tf').onsubmit = e => { e.preventDefault(); const t = $('#tn').value.trim(); if (!t) return; closeSheet(); start(t[0].toUpperCase() + t.slice(1)); };
  },
  toggle: b => { const s = cur(), n = b.dataset.name; S.open = S.open === n ? null : n; if (S.open) prefill(s, s.ex.find(e => e.name === n)); render(); [...view.querySelectorAll('.exhead')].find(x => x.dataset.name === n)?.focus({ preventScroll: true }); },
  w: b => { syncDraft(); const s = cur(); S.draft.w = C.stepWeight(past(S.open, s), S.draft.w, Number(b.dataset.d)); $('#dw').value = val(S.draft.w); },
  r: b => { syncDraft(); S.draft.r = Math.min(200, Math.max(1, S.draft.r + Number(b.dataset.d))); $('#dr').value = S.draft.r; },
  addset: () => addSet(false), adddrop: () => addSet(true),
  editset: b => editSetSheet(b.dataset.name, Number(b.dataset.i)),
  detail: b => detailSheet(b.dataset.name),
  up: async b => { const s = cur(), i = s.ex.findIndex(e => e.name === b.dataset.name); if (i < 1) return; [s.ex[i - 1], s.ex[i]] = [s.ex[i], s.ex[i - 1]]; await save(s); render(); },
  dropex: async b => { const s = cur(), i = s.ex.findIndex(e => e.name === b.dataset.name), [e] = s.ex.splice(i, 1); S.open = null; await save(s); render(); toast(`${e.name} scos.`, 'Anulează', async () => { s.ex.splice(i, 0, e); await save(s); render(); }); },
  note: b => {
    const name = b.dataset.name;
    openSheet(`${head(name)}<form id="of" class="stack"><label>Notă, afișată de fiecare dată<input id="on" maxlength="120" autocomplete="off" placeholder="de exemplu: scaunul la nivelul 4" value="${esc(notes[name])}"></label><button class="btn">Salvează</button></form>`);
    $('#of').onsubmit = async e => { e.preventDefault(); const value = $('#on').value.trim(); try { await db.put('kv', { id: 'note:' + name, value }); } catch { return toast('Nu am putut salva pe dispozitiv.'); } notes[name] = value; closeSheet(); render(); };
  },
  addex: addExSheet, menu: menuSheet, import: importSheet,
  finish: async () => {
    const s = cur(), first = !s.done;
    if (first && !s.ex.some(e => e.sets.length)) return toast('Nu ai salvat niciun set. Poți șterge antrenamentul din cele trei puncte.');
    if (first) s.obs = C.toText(s); // butonul e și link spre Obsidian, care se deschide singur
    if (!await complete(s)) { if (first) delete s.obs; return; }
    S.sid = null; S.open = null; S.tab = 'history'; render(); scrollTo(0, 0); if (first) toast('Antrenament salvat și trimis în Obsidian.');
  },
  sent: b => { // linkul se deschide singur
    const s = sessions.find(x => x.id === b.dataset.id); s.obs = C.toText(s); save(s);
    setTimeout(() => { if (sheet.open) closeSheet(); render(); }, 300);
  },
  obsset: () => {
    openSheet(`${head('Unde salvez în Obsidian')}<form id="vf" class="stack"><label>Folder<input id="vd" autocomplete="off" autocapitalize="off" value="${esc(obs.folder)}"></label><label>Vault, doar dacă ai mai multe<input id="vv" autocomplete="off" autocapitalize="off" value="${esc(obs.vault)}"></label><button class="btn">Salvează</button></form>`);
    $('#vf').onsubmit = async e => {
      e.preventDefault(); const value = { folder: $('#vd').value.trim().replace(/^\/+|\/+$/g, ''), vault: $('#vv').value.trim() };
      try { await db.put('kv', { id: 'obsidian', value }); } catch { return toast('Nu am putut salva pe dispozitiv.'); }
      obs = value; closeSheet(); render();
    };
  },
  opensession: b => { S.sid = b.dataset.id; S.open = null; S.tab = 'train'; render(); scrollTo(0, 0); },
  more: () => { S.limit += 30; render(); },
  copyall: () => copy(sessions.slice().sort(C.order).map(C.toText).join('\n'), 'Tot jurnalul e copiat.'),
  close: closeSheet,
  export: async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await db.dump())], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `sala-${C.dayKey()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-tab]'); if (!b) return;
  if (b.dataset.tab) { if (S.tab === 'train' && cur()?.done || b.dataset.tab !== 'train') S.sid = null; S.tab = b.dataset.tab; S.q = ''; render(); scrollTo(0, 0); return; }
  (act[b.dataset.act] || base[b.dataset.act])?.(b);
});
view.addEventListener('input', e => {
  if (e.target.id === 'pq') { S.q = e.target.value; const p = document.createElement('div'); p.innerHTML = progressView(); $('#pl').innerHTML = p.querySelector('#pl').innerHTML; }
});
view.addEventListener('focusin', e => { if (['dw', 'dr'].includes(e.target.id)) setTimeout(() => e.target.select(), 0); });
view.addEventListener('change', async e => {
  if (e.target.id !== 'imp' || !e.target.files[0]) return;
  const file = e.target.files[0]; e.target.value = '';
  let d; try { d = JSON.parse(await file.text()); } catch { return toast('Fișierul nu este o copie validă a jurnalului de sală.'); }
  if (!confirm(`Importul înlocuiește tot jurnalul de pe telefon (${sessions.length} antrenamente) cu cel din fișier (${d?.sessions?.length ?? 0}). Continui?`)) return;
  try { await db.restore(d); await load(); S.sid = null; render(); toast('Jurnal importat.'); } catch (x) { toast(x.message); }
});

document.addEventListener('visibilitychange', async () => { if (!document.hidden && await closeOld()) render(); });

try {
  await db.open(); await load(); await closeOld(); render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Fără mod offline:', e.message));
} catch (e) {
  console.error(e);
  if (!view.innerHTML) view.innerHTML = '<h1>Jurnalul nu s-a deschis</h1><p>Browserul blochează salvarea datelor. Ieși din modul privat și încearcă din nou.</p>';
}
