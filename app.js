// ORC Fangbuch fürs Handy. Fänge bleiben auf dem Handy (IndexedDB), bis sie mit „An ORC senden“
// als Datei über das Teilen-Menü in Google Drive (Startseite › fangbuch-import) landen. ORC liest sie dort ein.
// Keine Konten, keine Server: Netz wird nur fürs Wetter (Open-Meteo) gebraucht. Alle Inhalte nur als Text eingesetzt.
'use strict';
const $ = id => document.getElementById(id);
const ICONS = {
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  send: '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/>',
  camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  'map-pin': '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98"/><path d="m15.41 6.51-6.82 3.98"/>',
  download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  fish: '<path d="M6.5 12c.94-3.46 4.94-6 8.5-6s6.06 2.54 7 6c-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6"/><path d="M18 12v.5"/><path d="M16 17.93a9.77 9.77 0 0 1 0-11.86"/><path d="M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.innerHTML = ICONS[name] || ''; return s; // nur feste, eigene Symbole
}
const paintIcons = (r = document) => r.querySelectorAll('[data-icon]').forEach(x => { if (!x.firstChild) x.replaceWith(icon(x.dataset.icon)); });
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
let tt; function toast(t, bad = false) { const x = $('toast'); x.textContent = t; x.classList.toggle('bad', bad); x.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => x.classList.remove('show'), bad ? 6000 : 3200); }
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const numIn = (v, min, max) => { const s = String(v ?? '').trim().replace(',', '.'); if (!s) return null; const x = Number(s); return Number.isFinite(x) && x >= min && x <= max ? Math.round(x * 100) / 100 : NaN; };
const fmt = (n, d = 1) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: d });
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12));

// ---------- Speicher (IndexedDB) ----------
let dbp;
function db() {
  return dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('orc-fangbuch', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('faenge', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((ok, no) => { const t = d.transaction('faenge', mode); const s = t.objectStore('faenge'); const out = fn(s); t.oncomplete = () => ok(out?.result ?? out); t.onerror = () => no(t.error); });
}
const all = () => tx('readonly', s => s.getAll());
const put = e => tx('readwrite', s => s.put(e));
const del = id => tx('readwrite', s => s.delete(id));

// ---------- Mond (wie in ORC) ----------
function moonPhase(date) {
  const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14);
  const age = (((date - ref) / 864e5) % syn + syn) % syn;
  const illum = (1 - Math.cos(2 * Math.PI * age / syn)) / 2;
  const names = [['Neumond', '🌑'], ['Zunehmende Sichel', '🌒'], ['Erstes Viertel', '🌓'], ['Zunehmender Mond', '🌔'], ['Vollmond', '🌕'], ['Abnehmender Mond', '🌖'], ['Letztes Viertel', '🌗'], ['Abnehmende Sichel', '🌘']];
  const [name, ic] = names[Math.round(age / syn * 8) % 8];
  return { name, icon: ic, illum };
}

// ---------- Wetter (Open-Meteo, gleiche Felder wie ORC) ----------
async function geocode(name) {
  const q = new URL('https://geocoding-api.open-meteo.com/v1/search');
  q.search = new URLSearchParams({ name, count: 1, language: 'de', countryCode: 'DE' });
  const d = await (await fetch(q)).json();
  const r = d.results?.[0]; return r ? { lat: r.latitude, lon: r.longitude, name: r.name } : null;
}
async function weatherFor(f) {
  if (!navigator.onLine) return null;
  const today = ymd(new Date());
  if (f.date > today) return null;
  let place = f.lat != null ? { lat: f.lat, lon: f.lon, name: 'Standort am Wasser' } : await geocode(f.lake);
  if (!place) return null;
  const age = (Date.parse(today) - Date.parse(f.date)) / 864e5;
  const q = new URL(age <= 85 ? 'https://api.open-meteo.com/v1/forecast' : 'https://archive-api.open-meteo.com/v1/archive');
  q.search = new URLSearchParams({ latitude: place.lat, longitude: place.lon, timezone: 'auto', start_date: addDays(f.date, -1), end_date: f.date,
    hourly: 'temperature_2m,pressure_msl,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation,weather_code' });
  const H = (await (await fetch(q)).json()).hourly || {};
  const i = (H.time || []).indexOf(`${f.date}T${(f.time || '12:00').slice(0, 2)}:00`);
  if (i < 0 || H.pressure_msl?.[i] == null) return null;
  const at = k => H[k]?.[i];
  const m = moonPhase(new Date(`${f.date}T${f.time || '12:00'}:00`));
  return { temp: at('temperature_2m'), pressure: at('pressure_msl'), trend3: H.pressure_msl[i - 3] != null ? at('pressure_msl') - H.pressure_msl[i - 3] : null,
    wind: at('wind_speed_10m'), windDir: at('wind_direction_10m'), clouds: at('cloud_cover'), rain: [0, 1, 2].reduce((s, k) => s + (H.precipitation?.[i - k] || 0), 0),
    code: at('weather_code'), moon: m.name, moonIcon: m.icon, illum: m.illum, place: place.name, source: 'handy' };
}

// ---------- Foto verkleinern ----------
async function shrink(file, max = 1600) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

// ---------- Liste ----------
// Status: „im ORC“ erst, wenn der Fang im Stand vom ORC wieder auftaucht. Gesendet, aber noch nicht bestätigt = „unterwegs“.
const isOpen = f => !f.sentAt || f.updated > f.sentAt;
const isUnconfirmed = f => !isOpen(f) && f.inOrc === false;
let FAENGE = [];
// Gruppieren & Filtern (Auswahl bleibt gespeichert)
const GROUPS = { jahr: ['Jahr', f => f.date.slice(0, 4)], monat: ['Monat', f => f.date.slice(0, 7)], see: ['See', f => f.lake || '–'], fisch: ['Fisch', f => f.fish || 'Karpfen'], koeder: ['Köder', f => f.bait || '–'], rig: ['Rig', f => f.rig || 'ohne Rig'], blei: ['Bleisystem', f => f.lead || 'ohne Bleisystem'], keine: ['Keine', () => ''] };
const FILTERS = { fJahr: f => f.date.slice(0, 4), fSee: f => f.lake || '–', fFisch: f => f.fish || 'Karpfen', fKoeder: f => f.bait || '–', fRig: f => f.rig || 'ohne Rig' };
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const groupLabel = (g, k) => g === 'monat' ? `${MONTHS[+k.slice(5) - 1]} ${k.slice(0, 4)}` : k;
let closedGroups = new Set(JSON.parse(localStorage.closedGroups || '[]'));
function card(f) {
  const c = el('button', 'card fang'); c.type = 'button';
  if (f.photoData) { const i = el('img'); i.src = f.photoData; i.alt = 'Foto ansehen'; i.onclick = ev => { ev.stopPropagation(); openViewer(f.id); }; c.append(i); } else { const n = el('div', 'noimg'); n.append(icon('fish')); c.append(n); }
  const mid = el('div');
  mid.append(el('div', 't', [f.fish || 'Karpfen', f.weight != null ? fmt(f.weight, 2) + ' kg' : '', f.length != null ? fmt(f.length, 0) + ' cm' : ''].filter(Boolean).join(' · ')));
  const d = new Date(f.date + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' });
  mid.append(el('div', 's', `${d}${f.time ? ', ' + f.time : ''} · ${f.lake}`));
  mid.append(el('div', 's', ['Köder: ' + f.bait, f.rig, f.lead, f.depth != null ? fmt(f.depth, 1) + ' m' : '', f.baited ? 'Futterplatz' : ''].filter(Boolean).join(' · ')));
  c.append(mid);
  const open = isOpen(f), wait = isUnconfirmed(f);
  c.append(el('span', 'badge ' + (open ? 'open' : wait ? 'wait' : 'done'), open ? 'nicht gesendet' : wait ? 'unterwegs' : 'im ORC'));
  c.onclick = () => openDlg(f);
  return c;
}
function fillFilters() {
  for (const [id, fn] of Object.entries(FILTERS)) {
    const sel = $(id), cur = localStorage[id] || '';
    const vals = [...new Set(FAENGE.map(fn))].sort((a, b) => id === 'fJahr' ? b.localeCompare(a) : a.localeCompare(b, 'de'));
    const first = el('option', '', { fJahr: 'Alle Jahre', fSee: 'Alle Seen', fFisch: 'Alle Fische', fKoeder: 'Alle Köder', fRig: 'Alle Rigs' }[id]); first.value = '';
    sel.replaceChildren(first, ...vals.map(v => { const o = el('option', '', v); o.value = v; return o; }));
    sel.value = vals.includes(cur) ? cur : '';
  }
  for (const b of document.querySelectorAll('#grp button')) b.classList.toggle('on', b.dataset.g === (localStorage.groupBy || 'jahr'));
}
async function render() {
  FAENGE = (await all()).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const L = $('list'); L.replaceChildren();
  $('empty').hidden = FAENGE.length > 0;
  $('tools').hidden = FAENGE.length < 2;
  fillFilters();
  const shown = FAENGE.filter(f => Object.entries(FILTERS).every(([id, fn]) => !$(id).value || fn(f) === $(id).value));
  const g = GROUPS[localStorage.groupBy] ? localStorage.groupBy : 'jahr';
  const sum = list => { const top = list.filter(f => f.weight != null).sort((a, b) => b.weight - a.weight)[0]; return (list.length === 1 ? '1 Fang' : `${list.length} Fänge`) + (top ? ` · schwerster ${fmt(top.weight, 2)} kg` : ''); };
  $('fcount').textContent = shown.length === FAENGE.length ? '' : `${shown.length} von ${FAENGE.length} Fängen`;
  const stats = localStorage.view === 'stats' && FAENGE.length >= 2;
  $('grp').hidden = stats;
  document.querySelectorAll('.view-sw button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'stats') === stats));
  if (stats) { L.className = 'fs-list'; renderFangStats(L, shown, { maxRows: 6 }); }
  else if (g === 'keine' || FAENGE.length < 2) { L.className = ''; for (const f of shown) L.append(card(f)); }
  else {
    const groups = new Map();
    for (const f of shown) { const k = GROUPS[g][1](f); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
    let keys = [...groups.keys()];
    if (g === 'jahr' || g === 'monat') keys.sort((a, b) => b.localeCompare(a));
    else keys.sort((a, b) => groups.get(b).length - groups.get(a).length || a.localeCompare(b, 'de')); // häufigste zuerst
    L.className = '';
    for (const k of keys) {
      const det = el('details', 'grp'), id = g + ':' + k;
      det.open = !closedGroups.has(id);
      const sm = el('summary'); sm.append(el('b', '', groupLabel(g, k)), el('span', 'muted', sum(groups.get(k))));
      det.append(sm, ...groups.get(k).map(card));
      det.addEventListener('toggle', () => { det.open ? closedGroups.delete(id) : closedGroups.add(id); localStorage.closedGroups = JSON.stringify([...closedGroups].slice(-200)); });
      L.append(det);
    }
  }
  if (FAENGE.length && !shown.length && !stats) L.append(el('p', 'muted', 'Keine Fänge für diese Auswahl.'));
  // „unterwegs“ braucht kein Zutun (wird bei Bedarf selbst neu gesendet) → Sendefeld nur für wirklich offene Fänge
  const n = FAENGE.filter(f => isOpen(f) || (isUnconfirmed(f) && !localStorage.gCanWrite)).length;
  const auto = !!(GOOGLE_CLIENT_ID && localStorage.gCanWrite);
  $('send-hint').textContent = auto ? 'Geht direkt in deinen Drive-Ordner Startseite › VOM HANDY. Du musst nichts auswählen.' : 'Im Teilen-Menü Drive wählen und den Ordner Startseite › VOM HANDY nehmen. ORC übernimmt die Fänge dann von selbst.';
  $('sendbox').hidden = n === 0;
  $('open-n').textContent = n === 1 ? '1 Fang' : `${n} Fänge`;
  fillLists();
}
document.querySelectorAll('.view-sw button').forEach(b => b.onclick = () => { localStorage.view = b.dataset.v; render(); });
document.querySelectorAll('#grp button').forEach(b => b.onclick = () => { localStorage.groupBy = b.dataset.g; render(); });
for (const id of Object.keys(FILTERS)) $(id).onchange = () => { localStorage[id] = $(id).value; render(); };
$('freset').onclick = () => { for (const id of Object.keys(FILTERS)) localStorage[id] = ''; render(); };
function fillLists() {
  const uniq = k => [...new Set(FAENGE.map(f => f[k]).filter(Boolean))].slice(0, 30);
  for (const [id, k] of [['lakes', 'lake'], ['baits', 'bait'], ['rigs', 'rig'], ['leads', 'lead']]) { const dl = $(id); dl.replaceChildren(...uniq(k).map(v => { const o = el('option'); o.value = v; return o; })); }
}

// ---------- Bildbetrachter ----------
// Tippen aufs Foto = Vollbild. Wischen links/rechts = nächster Fang, zwei Finger oder Doppeltipp = Zoom,
// nach unten wischen, × oder Zurück-Taste = schließen.
let VIEW = [], vi = 0, zoom = 1, panX = 0, panY = 0;
function openViewer(id) {
  VIEW = FAENGE.filter(f => f.photoData && Object.entries(FILTERS).every(([fid, fn]) => !$(fid).value || fn(f) === $(fid).value));
  vi = Math.max(0, VIEW.findIndex(f => f.id === id));
  $('viewer').hidden = false; document.body.classList.add('noscroll');
  history.pushState({ viewer: 1 }, '');
  showView();
}
function closeViewer(fromHistory = false) {
  if ($('viewer').hidden) return;
  $('viewer').hidden = true; document.body.classList.remove('noscroll');
  if (!fromHistory && history.state?.viewer) history.back();
}
addEventListener('popstate', () => closeViewer(true));
function caption(f) {
  const d = new Date(f.date + 'T12:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return { t: [f.fish || 'Karpfen', f.weight != null ? fmt(f.weight, 2) + ' kg' : '', f.length != null ? fmt(f.length, 0) + ' cm' : ''].filter(Boolean).join(' · '),
    s: [d + (f.time ? ', ' + f.time : ''), f.lake, f.bait ? 'Köder: ' + f.bait : ''].filter(Boolean).join(' · ') };
}
function showView() {
  const f = VIEW[vi]; if (!f) return closeViewer();
  zoom = 1; panX = panY = 0; applyZoom();
  $('v-img').src = f.photoData;
  const c = caption(f); $('v-t').textContent = c.t; $('v-s').textContent = c.s;
  $('v-n').textContent = VIEW.length > 1 ? `${vi + 1} / ${VIEW.length}` : '';
  $('v-prev').hidden = vi === 0; $('v-next').hidden = vi >= VIEW.length - 1;
}
function applyZoom() { $('v-img').style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`; $('v-cap').classList.toggle('dim', zoom > 1); }
const step = d => { const n = vi + d; if (n >= 0 && n < VIEW.length) { vi = n; showView(); } };
$('v-prev').onclick = () => step(-1); $('v-next').onclick = () => step(1); $('v-close').onclick = () => closeViewer();
addEventListener('keydown', e => { if ($('viewer').hidden) return; if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); if (e.key === 'Escape') closeViewer(); });
(() => {
  const st = $('v-stage'); let p = new Map(), start = null, pinch = null, lastTap = 0;
  const dist = () => { const [a, b] = [...p.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  st.addEventListener('pointerdown', e => {
    st.setPointerCapture(e.pointerId); p.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (p.size === 2) { pinch = { d: dist(), z: zoom }; start = null; }
    else if (p.size === 1) start = { x: e.clientX, y: e.clientY, px: panX, py: panY, t: Date.now() };
  });
  st.addEventListener('pointermove', e => {
    if (!p.has(e.pointerId)) return; p.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && p.size === 2) { zoom = Math.min(5, Math.max(1, pinch.z * dist() / pinch.d)); if (zoom === 1) panX = panY = 0; applyZoom(); return; }
    if (start && zoom > 1) { panX = start.px + e.clientX - start.x; panY = start.py + e.clientY - start.y; applyZoom(); }
    else if (start) { $('v-img').style.transform = `translate(${e.clientX - start.x}px, ${Math.max(0, e.clientY - start.y)}px)`; }
  });
  const end = e => {
    if (!p.has(e.pointerId)) return; p.delete(e.pointerId);
    if (pinch) { if (p.size < 2) pinch = null; return; }
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y, quick = Date.now() - start.t < 250;
    if (zoom === 1) {
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      else if (dy > 100 && dy > Math.abs(dx)) return closeViewer();
      applyZoom();
    }
    if (quick && Math.abs(dx) < 10 && Math.abs(dy) < 10) { // Tipp
      if (Date.now() - lastTap < 300) { zoom = zoom > 1 ? 1 : 2.5; panX = panY = 0; applyZoom(); lastTap = 0; }
      else lastTap = Date.now();
    }
    start = null;
  };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
})();
// Teilen: Foto mit Beschriftung an WhatsApp & Co. schicken
$('v-share').onclick = async () => {
  const f = VIEW[vi]; if (!f) return;
  try {
    // Ohne await vor share(): sonst zählt der Tipp nicht mehr als Auslöser (und fetch(data:) verbietet die CSP)
    const [head, b64] = f.photoData.split(','), bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const type = (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    const file = new File([u8], `Fang-${f.date}.${type.includes('png') ? 'png' : 'jpg'}`, { type });
    const c = caption(f);
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: `${c.t} · ${new Date(f.date + 'T12:00:00').toLocaleDateString('de-DE')}` }); // ohne See und Köder: der Spot bleibt geheim
    else { const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove(); toast('Foto gespeichert (Downloads).'); }
  } catch (e) { if (e.name !== 'AbortError') toast('Teilen nicht möglich: ' + (e.message || e.name), true); }
};

// ---------- Eingabe ----------
let editing = null, photo = null, pos = null, photoChanged = false;
function openDlg(f = null) {
  editing = f; const F = $('form'); F.reset(); $('err').hidden = true;
  F.querySelectorAll('.req').forEach(x => x.classList.remove('req'));
  const now = new Date(), last = FAENGE[0];
  $('dlg-title').textContent = f ? 'Fang bearbeiten' : 'Neuer Fang';
  const v = f || { date: ymd(now), time: `${pad(now.getHours())}:${pad(now.getMinutes())}`, fish: 'Karpfen', released: true,
    lake: last?.lake || '', spot: last && last.date >= addDays(ymd(now), -4) ? last.spot : '', bait: last?.bait || '', rig: last?.rig || '', lead: last?.lead || '', depth: last && last.date >= addDays(ymd(now), -4) ? last.depth : null };
  for (const k of ['date', 'time', 'fish', 'lake', 'spot', 'bait', 'rig', 'lead', 'note']) F.elements[k].value = v[k] ?? '';
  F.elements.weight.value = v.weight != null ? String(v.weight).replace('.', ',') : '';
  F.elements.tiefe.value = v.depth != null ? String(v.depth).replace('.', ',') : '';
  F.elements.laenge.value = v.length != null ? String(v.length).replace('.', ',') : '';
  F.elements.released.checked = v.released !== false;
  F.elements.baited.checked = v.baited === true; F.elements.baited.dataset.unknown = f && f.baited == null ? '1' : '';
  photo = f?.photoData || null; photoChanged = false; showPhoto();
  pos = f && f.lat != null ? { lat: f.lat, lon: f.lon } : null;
  $('gps-txt').textContent = pos ? 'Standort gespeichert' : '';
  $('del').hidden = !f;
  $('dlg').showModal();
  if (!f) locate(true);
}
function showPhoto() { $('photo-img').hidden = !photo; if (photo) $('photo-img').src = photo; $('photo-hint').hidden = !!photo; $('photo-del').hidden = !photo; }
function locate(quiet) {
  if (!navigator.geolocation) return;
  if (!quiet) $('gps-txt').textContent = 'Suche Standort …';
  navigator.geolocation.getCurrentPosition(p => { pos = { lat: Math.round(p.coords.latitude * 1e5) / 1e5, lon: Math.round(p.coords.longitude * 1e5) / 1e5 }; $('gps-txt').textContent = 'Standort gespeichert'; },
    () => { if (!quiet) $('gps-txt').textContent = 'Standort nicht verfügbar'; }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
}
$('photo').onchange = async e => { const file = e.target.files?.[0]; if (!file) return; try { photo = await shrink(file); photoChanged = true; showPhoto(); } catch { toast('Foto konnte nicht gelesen werden.', true); } e.target.value = ''; };
$('photo-del').onclick = () => { photo = null; photoChanged = true; showPhoto(); };
$('gps').onclick = () => locate(false);
$('form').elements.baited.onchange = e => { e.target.dataset.unknown = ''; };
$('close').onclick = () => $('dlg').close();
$('new').onclick = () => openDlg();
$('del').onclick = async () => {
  if (!editing || !confirmDel()) return;
  await del(editing.id); $('dlg').close(); toast('Fang vom Handy entfernt. Im ORC bleibt er, falls schon gesendet.'); render();
};
let delArmed = 0; function confirmDel() { if (Date.now() - delArmed < 4000) return true; delArmed = Date.now(); toast('Zum Löschen nochmal auf „Löschen“ tippen.'); return false; }
$('form').onsubmit = async ev => {
  ev.preventDefault();
  const F = ev.target.elements, miss = [];
  F.weight.classList.remove('req'); F.laenge.classList.remove('req'); F.tiefe.classList.remove('req');
  for (const k of ['date', 'lake', 'bait']) { const bad = !F[k].value.trim(); F[k].classList.toggle('req', bad); if (bad) miss.push(k); }
  const weight = numIn(F.weight.value, 0.01, 200), length = numIn(F.laenge.value, 1, 300);
  if (Number.isNaN(weight)) { F.weight.classList.add('req'); miss.push('w'); }
  if (Number.isNaN(length)) { F.laenge.classList.add('req'); miss.push('l'); }
  const depth = numIn(F.tiefe.value, 0.1, 100);
  if (Number.isNaN(depth)) { F.tiefe.classList.add('req'); miss.push('t'); }
  if (miss.length) { $('err').textContent = 'Bitte die rot markierten Felder ausfüllen bzw. prüfen.'; $('err').hidden = false; return; }
  const f = {
    id: editing?.id || uuid(), date: F.date.value, time: F.time.value, fish: F.fish.value.trim() || 'Karpfen', weight, length,
    bait: F.bait.value.trim(), lake: F.lake.value.trim(), spot: F.spot.value.trim(), rig: F.rig.value.trim(), lead: F.lead.value.trim(), depth, baited: F.baited.dataset.unknown && !F.baited.checked ? null : F.baited.checked, released: F.released.checked,
    note: F.note.value.trim(), lat: pos?.lat ?? null, lon: pos?.lon ?? null, photoData: photo,
    orcPhoto: editing?.orcPhoto || '', photoFromOrc: !!(editing?.photoFromOrc && !photoChanged && photo),
    weather: editing?.weather || null, created: editing?.created || new Date().toISOString(), updated: new Date().toISOString(), sentAt: editing?.sentAt || null,
  };
  const changed = !editing || ['date', 'time', 'lake', 'lat'].some(k => editing[k] !== f[k]);
  $('dlg').close();
  if (changed || !f.weather) { try { f.weather = await weatherFor(f); } catch { f.weather = null; } }
  await put(f); await render();
  toast(f.weather ? 'Gespeichert, mit Wetter.' : 'Gespeichert. Das Wetter holt ORC später nach.');
  setTimeout(tryAutoSend, 1500);
};

// ---------- An ORC senden ----------
const openFaenge = () => FAENGE.filter(f => isOpen(f) || (isUnconfirmed(f) && Date.now() - Date.parse(f.sentAt) > 30 * 60e3));
function exportFile(open) {
  const now = new Date();
  const data = { typ: 'orc-fangbuch', version: 1, exported: now.toISOString(), entries: open.map(({ sentAt, orcPhoto, photoFromOrc, photoName, ...e }) => photoFromOrc ? { ...e, photoData: undefined } : e) };
  return { name: `ORC-Fang-${ymd(now)}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.txt`, text: JSON.stringify(data) };
}
$('send').onclick = async () => {
  // Verbunden mit Senderecht: direkt hochladen, ohne Teilen-Menü und ohne Ordnersuche
  if (GOOGLE_CLIENT_ID && localStorage.gCanWrite) {
    $('send').disabled = true;
    try { FAENGE.forEach(f => { if (isUnconfirmed(f)) f.sentAt = '1970-01-01T00:00:00Z'; }); if (!(await gUpload(false))) toast('Kein Netz. Der Fang geht raus, sobald du Netz hast.'); }
    catch (e) { toast(e.message, true); }
    finally { $('send').disabled = false; }
    return;
  }
  const open = FAENGE.filter(f => isOpen(f) || isUnconfirmed(f));
  if (!open.length) return;
  // Fehlendes Wetter jetzt nachholen, wenn Netz da ist
  for (const f of open) if (!f.weather) { try { f.weather = await weatherFor(f); if (f.weather) await put(f); } catch { /* ORC holt es nach */ } }
  const { name, text } = exportFile(open);
  const file = new File([text], name, { type: 'text/plain' });
  let ok = false;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); ok = true; }
    catch (e) { if (e.name === 'AbortError') return toast('Abgebrochen. Die Fänge bleiben auf dem Handy.'); }
  }
  if (!ok) { // Ersatz: Datei herunterladen, dann in der Drive-App hochladen
    const a = el('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove();
    toast('Datei gespeichert. Bitte in der Drive-App in „Startseite › VOM HANDY“ hochladen.');
  }
  const t = new Date().toISOString();
  for (const f of open) { f.sentAt = t; f.inOrc = false; await put(f); }
  render();
  if (ok) toast(open.length === 1 ? '1 Fang gesendet.' : `${open.length} Fänge gesendet.`);
};

// ---------- Vom ORC holen ----------
// ORC legt bei jeder Änderung „Fangbuch.txt“ in Drive (Startseite › ZUM HANDY) ab. Die Datei hier auswählen:
// Was am PC geändert wurde, kommt aufs Handy; am PC Gelöschtes verschwindet. Noch nicht gesendete Handy-Änderungen bleiben.
$('pull').onclick = () => { $('pull-hint').hidden = false; };
// Beim Öffnen erinnern, wenn länger als 12 Std. nicht geholt (eine Web-App darf Drive nicht selbst lesen)
function pullReminder() {
  const last = Number(localStorage.lastPull || 0), snooze = localStorage.pullSnooze === ymd(new Date());
  const show = !snooze && Date.now() - last > 12 * 3600e3;
  $('pullbox').hidden = !show;
  if (show) $('pull-age').textContent = last ? 'Zuletzt geholt: ' + new Date(last).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Noch nie geholt.';
}
$('pull-later').onclick = () => { localStorage.pullSnooze = ymd(new Date()); pullReminder(); };
$('pull2').onchange = ev => $('pull').onchange(ev);
$('pull').onchange = async ev => {
  const file = ev.target.files?.[0]; ev.target.value = ''; $('pull-hint').hidden = true;
  if (!file) return;
  await applyStand(await file.text());
};
async function applyStand(text, quiet = false) {
  let data;
  try { data = JSON.parse(text); } catch { return toast('Falsche Datei. Bitte in Drive › Startseite › „ZUM HANDY“ die Datei „Fangbuch“ wählen.', true); }
  if (data?.typ === 'orc-fangbuch') return toast('Das ist eine Datei, die du selbst vom Handy gesendet hast. Bitte im Ordner „ZUM HANDY“ die Datei „Fangbuch“ wählen.', true);
  if (data?.typ !== 'orc-fangbuch-stand' || !Array.isArray(data.entries)) return toast('Falsche Datei. Bitte in Drive › Startseite › „ZUM HANDY“ die Datei „Fangbuch“ wählen.', true);
  const local = new Map((await all()).map(f => [f.id, f]));
  let neu = 0, geaendert = 0, weg = 0, behalten = 0;
  const keys = ['date', 'time', 'fish', 'weight', 'length', 'bait', 'lake', 'spot', 'rig', 'lead', 'depth', 'baited', 'released', 'note', 'lat', 'lon', 'weather', 'created'];
  const inStand = new Set(data.entries.map(e => e?.id));
  const gone = new Set(data.deleted || []);
  for (const f of local.values()) {
    const has = inStand.has(f.id);
    if (has && f.inOrc !== true) { f.inOrc = true; await put(f); }
    else if (!has && !gone.has(f.id) && !isOpen(f) && f.inOrc !== false) { f.inOrc = false; await put(f); } // gesendet, aber im ORC (noch) nicht da
  }
  for (const e of data.entries) {
    if (!e?.id) continue;
    const f = local.get(e.id);
    if (f && (!f.sentAt || f.updated > f.sentAt)) { behalten++; if ((f.orcPhoto || '') !== (e.photo || '')) { f.orcPhoto = e.photo || ''; await put(f); } continue; } // Handy-Änderung noch nicht im ORC → nicht überschreiben, nur Fotoverweis merken
    const stamp = e.updated || data.exported;
    if (f && (f.orcPhoto || '') === (e.photo || '') && keys.every(k => JSON.stringify(f[k] ?? null) === JSON.stringify(e[k] ?? null))) continue;
    const g = { ...(f || { photoData: null }), id: e.id, updated: stamp, sentAt: stamp, inOrc: true };
    for (const k of keys) g[k] = e[k] ?? null;
    g.orcPhoto = e.photo || '';
    await put(g); f ? geaendert++ : neu++;
  }
  for (const id of data.deleted || []) { const f = local.get(id); if (f && f.sentAt && !(f.updated > f.sentAt)) { await del(id); weg++; } }
  localStorage.lastPull = Date.now(); pullReminder();
  await render();
  const parts = [neu && `${neu} neu`, geaendert && `${geaendert} geändert`, weg && `${weg} gelöscht`].filter(Boolean);
  if (quiet && !parts.length) return;
  toast((parts.length ? 'Vom ORC übernommen: ' + parts.join(', ') + '.' : 'Alles schon auf dem neuesten Stand.') + (behalten ? ` ${behalten} noch nicht gesendete Handy-Änderung(en) behalten.` : ''));
}

// ---------- Abgleich über Google (nur Lesen) ----------
// Die App meldet sich mit Ronnys Freigabe bei Google an (Bereich drive.readonly = Drive nur LESEN, nichts ändern/löschen)
// und liest Startseite › ZUM HANDY › Fangbuch.txt selbst. Google gibt einer Web-App den Zugang je 1 Std.
const GOOGLE_CLIENT_ID = window.ORC_CONFIG?.googleClientId || '';
// drive.readonly = alles nur LESEN; drive.file = nur Dateien ÄNDERN/ANLEGEN, die diese App selbst angelegt hat (zum Senden)
const SCOPES = 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file', SCOPE_V = '2';
let gToken = null, gExpires = 0, tokenClient = null;
try { const t = JSON.parse(localStorage.gTok || 'null'); if (t && t.exp > Date.now() + 60e3 && localStorage.gScopeV === SCOPE_V) { gToken = t.tok; gExpires = t.exp; } } catch { /* nichts */ }
function gReady() { return !!(window.google?.accounts?.oauth2); }
function gButton() {
  const on = !!GOOGLE_CLIENT_ID;
  $('gsync').hidden = !on;
  if (!on) return;
  const valid = gToken && gExpires > Date.now() + 60e3;
  $('gsync-txt').textContent = valid ? 'Mit ORC abgleichen' : (localStorage.gConnected ? 'Verbinden & abgleichen' : 'Mit Google verbinden');
  // Verbunden, aber Senden (noch) nicht erlaubt → eigener Knopf, der Google neu fragt
  $('gwrite').hidden = !(localStorage.gConnected && !localStorage.gCanWrite);
  // Mit Google-Abgleich braucht es die Datei-Erinnerung nicht
  if (localStorage.gConnected) $('pullbox').hidden = true;
}
function getToken(force = false) {
  return new Promise((ok, no) => {
    if (!force && gToken && gExpires > Date.now() + 60e3) return ok(gToken);
    if (!gReady()) return no(new Error('Google-Anmeldung lädt noch. Bitte gleich nochmal tippen (Netz nötig).'));
    tokenClient ||= google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: SCOPES, callback: () => {} });
    tokenClient.callback = r => {
      if (r.error) return no(new Error('Google hat die Anmeldung nicht erlaubt (' + r.error + ').'));
      localStorage.gCanWrite = google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/drive.file') ? '1' : '';
      localStorage.gScopeV = SCOPE_V;
      gToken = r.access_token; gExpires = Date.now() + (Number(r.expires_in) || 3600) * 1000;
      localStorage.gTok = JSON.stringify({ tok: gToken, exp: gExpires }); localStorage.gConnected = '1';
      ok(gToken);
    };
    tokenClient.error_callback = e => no(new Error(e?.type === 'popup_closed' ? 'Anmeldung abgebrochen.' : 'Anmeldung nicht möglich.'));
    // Neue Freigabe (Senden) noch nicht erteilt → einmal Zustimmung zeigen
    tokenClient.requestAccessToken({ prompt: !force && localStorage.gConnected && localStorage.gScopeV === SCOPE_V && localStorage.gCanWrite ? '' : 'consent' });
  });
}
async function gapi(url, tok) {
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + tok } });
  if (r.status === 401) { gToken = null; localStorage.removeItem('gTok'); throw new Error('Google-Zugang abgelaufen. Bitte nochmal tippen.'); }
  if (!r.ok) throw new Error('Google Drive antwortet nicht (' + r.status + ').');
  return r;
}
const gq = s => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
async function gSync(quiet = false) {
  if (!navigator.onLine) { if (!quiet) toast('Kein Netz. Abgleich geht, sobald du Netz hast.', true); return; }
  const tok = await getToken();
  const list = async query => (await (await gapi('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({ q: query, fields: 'files(id,name,modifiedTime)', orderBy: 'modifiedTime desc', pageSize: '10' }), tok)).json()).files || [];
  const dirs = await list(`name = ${gq('ZUM HANDY')} and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  let file = null;
  for (const d of dirs) { const f = (await list(`${gq(d.id)} in parents and name contains ${gq('Fangbuch')} and trashed = false`))[0]; if (f && (!file || f.modifiedTime > file.modifiedTime)) file = f; }
  if (!file) { if (!quiet) toast('In Drive gibt es noch keinen Ordner „ZUM HANDY“ mit „Fangbuch“. Bitte ORC am PC aktualisieren und das Fangbuch einmal öffnen.', true); return; }
  if (quiet && localStorage.gLastFile === file.id + file.modifiedTime) return gPhotos(tok, list, true); // Stand unverändert
  const text = await (await gapi(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`, tok)).text();
  await applyStand(text, quiet);
  localStorage.gLastFile = file.id + file.modifiedTime;
  await gPhotos(tok, list, quiet);
  localStorage.lastPull = Date.now();
}
// Fotos der ORC-Fänge aus Drive (Startseite › fangbuch-fotos) holen und fürs Handy verkleinern
async function gPhotos(tok, list, quiet = false) {
  const mine = await all();
  const need = mine.filter(f => f.orcPhoto && !(f.photoData && !f.photoFromOrc) && (!f.photoData || f.photoName !== f.orcPhoto));
  let n = 0; const fehler = [];
  for (const f of need.slice(0, 40)) {
    try {
      const hit = (await list(`name = ${gq(f.orcPhoto)} and trashed = false`))[0];
      if (!hit) { fehler.push('Foto „' + f.orcPhoto.slice(-12) + '“ nicht in Drive gefunden'); continue; }
      const blob = await (await gapi(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(hit.id)}?alt=media`, tok)).blob();
      f.photoData = await shrink(blob, 1600); f.photoFromOrc = true; f.photoName = f.orcPhoto;
      await put(f); n++;
    } catch (e) { fehler.push(e.message || String(e)); }
  }
  localStorage.gPhotoInfo = JSON.stringify({ at: new Date().toISOString(), need: need.length, ok: n, fehler, ohneVerweis: mine.filter(f => !f.photoData && !f.orcPhoto).length });
  if (n) await render();
  if (n || (!quiet && fehler.length)) toast((n ? (n === 1 ? '1 Foto vom ORC geholt.' : `${n} Fotos vom ORC geholt.`) : '') + (fehler.length ? ' Foto-Problem: ' + fehler[0] : ''), !!fehler.length && !n);
}
$('gwrite').onclick = async () => {
  try {
    await getToken(true);
    if (!localStorage.gCanWrite) toast('Senden ist noch nicht erlaubt. Bitte bei Google auch das Häkchen für „Dateien anlegen“ setzen.', true);
    else { toast('Senden erlaubt. Neue Fänge gehen jetzt automatisch an ORC.'); await gUpload(false); }
  } catch (e) { toast(e.message, true); }
  gButton();
};
$('gsync').onclick = async () => {
  $('gsync').disabled = true;
  try { await gSync(false); await gUpload(false); } catch (e) { toast(e.message, true); }
  finally { $('gsync').disabled = false; gButton(); }
};
// Automatisch senden: Datei per Google nach Startseite › VOM HANDY hochladen (drive.file).
// Darf die App dort nichts anlegen, landet sie in „Meine Ablage“; ORC holt sie auch dort ab und räumt sie weg.
async function gUpload(quiet = false) {
  if (!GOOGLE_CLIENT_ID || !localStorage.gCanWrite || !navigator.onLine) return false;
  const open = openFaenge(); if (!open.length) return true;
  for (const f of open) if (!f.weather) { try { f.weather = await weatherFor(f); if (f.weather) await put(f); } catch { /* ORC holt es nach */ } }
  const tok = await getToken();
  const { name, text } = exportFile(open);
  const dirs = (await (await gapi('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({ q: `name = ${gq('VOM HANDY')} and mimeType = 'application/vnd.google-apps.folder' and trashed = false`, fields: 'files(id)', pageSize: '5' }), tok)).json()).files || [];
  const send = async parents => {
    const meta = { name, mimeType: 'text/plain', ...(parents ? { parents } : {}) };
    const b = 'orcfang' + Math.random().toString(36).slice(2);
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${text}\r\n--${b}--`;
    return fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'multipart/related; boundary=' + b }, body });
  };
  let r = dirs[0] ? await send([dirs[0].id]) : null;
  if (!r || !r.ok) r = await send(null); // Ersatz: Meine Ablage
  if (r.status === 401 || r.status === 403) { if (r.status === 401) { gToken = null; localStorage.removeItem('gTok'); } throw new Error('Senden nicht erlaubt (' + r.status + '). Bitte „Verbinden“ tippen und das Anlegen von Dateien erlauben.'); }
  if (!r.ok) throw new Error('Senden an Drive fehlgeschlagen (' + r.status + ').');
  const t = new Date().toISOString();
  for (const f of open) { f.sentAt = t; f.inOrc = false; await put(f); }
  await render();
  toast((open.length === 1 ? '1 Fang an Drive gesendet.' : `${open.length} Fänge an Drive gesendet.`) + ' „im ORC“ erscheint, sobald ORC am PC sie übernommen hat.');
  return true;
}
async function tryAutoSend() { try { if (gToken && gExpires > Date.now() + 60e3) await gUpload(true); } catch (e) { toast(e.message, true); } }

// Beim Öffnen: Ist der Zugang noch gültig (unter 1 Std.), still abgleichen
async function autoSync() { gButton(); if (GOOGLE_CLIENT_ID && gToken && gExpires > Date.now() + 60e3) { try { await gSync(true); } catch { /* still */ } await tryAutoSend(); gButton(); } }

// ---------- Start ----------
const APP_VERSION = '2.4';
function net() { $('net').textContent = navigator.onLine ? '' : 'ohne Netz'; $('net').classList.toggle('off', !navigator.onLine); }
addEventListener('online', () => { net(); autoSync(); }); addEventListener('offline', net); net();
paintIcons();
$('ver').textContent = 'App-Version ' + APP_VERSION + (GOOGLE_CLIENT_ID ? (localStorage.gCanWrite ? ' · Senden automatisch' : ' · Senden von Hand') : '');
pullReminder();
autoSync();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { pullReminder(); autoSync(); } });
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) {
  // Neue App-Version: sofort übernehmen und neu laden (auch wenn die App nur aus dem Hintergrund geholt wird)
  let reloading = false, hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; location.reload(); } hadController = true; });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); }));
}
// „Nach Update suchen“: Zwischenspeicher leeren und frisch laden (Fänge bleiben, die liegen in IndexedDB)
$('upd').onclick = async () => {
  if (!navigator.onLine) return toast('Kein Netz.', true);
  toast('Suche nach Update …');
  try {
    const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update();
    for (const k of await caches.keys()) await caches.delete(k);
  } catch { /* egal */ }
  location.replace(location.pathname + '?v=' + Date.now());
};
render();
