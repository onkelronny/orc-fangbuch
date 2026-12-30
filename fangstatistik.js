// Fangstatistik – gemeinsam für ORC (hobby.html) und die Handy-App (gleiche Datei).
// window.renderFangStats(box, entries) zeichnet Karten je Merkmal: Ort, Wetter, Temperatur, Luftdruck,
// Luftdruck-Tendenz, Bleisystem, Rig, Köder, Tiefe. Je Zeile: Anzahl, Anteil, Ø- und Höchstgewicht.
(function () {
  const nf = (v, d = 1) => Number(v).toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: 0, useGrouping: false });
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const band = (v, cuts, unit) => { // cuts aufsteigend → „unter a“, „a–b“, …, „über z“
    if (v == null || !Number.isFinite(+v)) return '';
    v = +v;
    if (v < cuts[0]) return `unter ${nf(cuts[0])} ${unit}`;
    for (let i = 1; i < cuts.length; i++) if (v < cuts[i]) return `${nf(cuts[i - 1])}–${nf(cuts[i])} ${unit}`;
    return `über ${nf(cuts[cuts.length - 1])} ${unit}`;
  };
  const sky = w => {
    if (!w) return '';
    const c = w.code;
    if (c != null) {
      if (c >= 95) return 'Gewitter';
      if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'Schnee';
      if (c >= 51) return 'Regen';
      if (c === 45 || c === 48) return 'Nebel';
      if (c === 3) return 'bedeckt';
      if (c === 2) return 'wolkig';
      return 'klar';
    }
    if (w.clouds == null) return '';
    return w.clouds >= 80 ? 'bedeckt' : w.clouds >= 35 ? 'wolkig' : 'klar';
  };
  const trend = w => w?.trend3 == null ? '' : w.trend3 <= -1 ? 'fallend' : w.trend3 >= 1 ? 'steigend' : 'stabil';
  const T = s => String(s || '').trim();
  const DIMS = [
    { key: 'ort', title: 'Ort', fn: e => T(e.lake) },
    { key: 'wetter', title: 'Wetter', fn: e => sky(e.weather) },
    { key: 'temp', title: 'Lufttemperatur', fn: e => band(e.weather?.temp, [0, 5, 10, 15, 20, 25], '°C'), order: 'band' },
    { key: 'druck', title: 'Luftdruck', fn: e => band(e.weather?.pressure, [1000, 1010, 1015, 1020, 1030], 'hPa'), order: 'band' },
    { key: 'tendenz', title: 'Luftdruck-Tendenz (3 Std.)', fn: e => trend(e.weather) },
    { key: 'blei', title: 'Bleisystem', fn: e => T(e.lead) },
    { key: 'rig', title: 'Rig', fn: e => T(e.rig) },
    { key: 'koeder', title: 'Köder', fn: e => T(e.bait) },
    { key: 'futter', title: 'Futterplatz', fn: e => e.baited === true ? 'mit Futterplatz' : e.baited === false ? 'ohne Futterplatz' : '' },
    { key: 'tiefe', title: 'Tiefe', fn: e => band(e.depth, [1, 2, 3, 5, 8], 'm'), order: 'band' },
  ];
  const bandNum = s => s.startsWith('unter') ? -1e9 : parseFloat(s.replace(/^über /, '').replace(',', '.')) + (s.startsWith('über') ? 1e6 : 0);

  function rows(entries, d) {
    const m = new Map(); let without = 0;
    for (const e of entries) {
      const k = d.fn(e);
      if (!k) { without++; continue; }
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(e);
    }
    const out = [...m.entries()].map(([label, list]) => {
      const w = list.map(e => +e.weight).filter(x => x > 0);
      return { label, n: list.length, avg: w.length ? w.reduce((a, b) => a + b, 0) / w.length : null, max: w.length ? Math.max(...w) : null };
    });
    if (d.order === 'band') out.sort((a, b) => bandNum(a.label) - bandNum(b.label));
    else out.sort((a, b) => b.n - a.n || (b.avg || 0) - (a.avg || 0) || a.label.localeCompare(b.label, 'de'));
    return { rows: out, without };
  }
  const best = r => r.rows.length ? [...r.rows].sort((a, b) => b.n - a.n || (b.avg || 0) - (a.avg || 0))[0] : null;

  window.renderFangStats = function (box, entries, opts = {}) {
    box.replaceChildren();
    if (!entries.length) { box.append(mk('p', 'fs-empty', 'Keine Fänge für diese Auswahl.')); return; }
    const total = entries.length;
    const res = DIMS.map(d => ({ d, r: rows(entries, d) }));
    // Kopf: was bisher am häufigsten gefangen hat
    const head = mk('div', 'fs-card fs-top');
    head.append(mk('h3', '', `Am erfolgreichsten bisher · ${total === 1 ? '1 Fang' : total + ' Fänge'}`));
    const ul = mk('ul', 'fs-best');
    for (const { d, r } of res) {
      const b = best(r);
      if (!b || r.rows.length < 1) continue;
      const li = mk('li');
      li.append(mk('span', 'fs-k', d.title.replace(' (3 Std.)', '')), mk('b', '', b.label), mk('span', 'fs-m', `${b.n} von ${total}`));
      ul.append(li);
    }
    head.append(ul);
    const cnt = entries.filter(e => +e.weight > 0);
    if (cnt.length) {
      const top = cnt.reduce((a, b) => (+b.weight > +a.weight ? b : a));
      head.append(mk('p', 'fs-note', `Ø Gewicht ${nf(cnt.reduce((a, b) => a + +b.weight, 0) / cnt.length)} kg · schwerster ${nf(+top.weight, 2)} kg`));
    }
    box.append(head);
    for (const { d, r } of res) {
      const c = mk('div', 'fs-card');
      c.append(mk('h3', '', d.title));
      if (!r.rows.length) { c.append(mk('p', 'fs-note', 'Noch keine Angaben.')); box.append(c); continue; }
      const maxN = Math.max(...r.rows.map(x => x.n));
      for (const x of r.rows.slice(0, opts.maxRows || 8)) {
        const row = mk('div', 'fs-row');
        const top = mk('div', 'fs-row-top');
        top.append(mk('span', 'fs-label', x.label), mk('span', 'fs-n', `${x.n} · ${Math.round(x.n / total * 100)} %`));
        const bar = mk('div', 'fs-bar'); const fill = mk('i'); fill.style.width = Math.max(4, x.n / maxN * 100) + '%'; bar.append(fill);
        row.append(top, bar);
        if (x.avg != null) row.append(mk('div', 'fs-w', `Ø ${nf(x.avg)} kg · max ${nf(x.max, 2)} kg`));
        c.append(row);
      }
      if (r.rows.length > (opts.maxRows || 8)) c.append(mk('p', 'fs-note', `+ ${r.rows.length - (opts.maxRows || 8)} weitere`));
      if (r.without) c.append(mk('p', 'fs-note', `${r.without} ohne Angabe`));
      box.append(c);
    }
  };
})();
