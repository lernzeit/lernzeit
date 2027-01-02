/**
 * Weitere Bild-Formate (02.01.2027), alle ohne Lesen zu verstehen und mit Aufloesung nach fuenf Sekunden:
 *   streichholz  Gleichung aus Streichhoelzern, eines umlegen. Das Skript prueft die Loesung.
 *   taeuschung   Optische Taeuschung, am Ende sieht man, dass beides gleich ist.
 *   zaehlen      Wie viele Klecksis einer Farbe huepfen herum? Am Ende wird mitgezaehlt.
 */
import { FARBE, GROESSE, dokument, esc } from './beitrag-vorlagen.mjs';

export const RZEIT = { start: 0.4, ende: 5.6, schluss: 8.4 };
export const TAEUSCHUNGEN = {
  laenge: { frage: 'Welche Linie ist länger?', antwort: 'Beide gleich lang!' },
  kreise: { frage: 'Welcher Kreis ist größer?', antwort: 'Beide gleich groß!' },
  grau: { frage: 'Welches Grau ist dunkler?', antwort: 'Dasselbe Grau!' },
  parallel: { frage: 'Sind die Linien schief?', antwort: 'Alle gerade!' },
};
export const ZAEHLFARBEN = { blau: '#3b82f6', gruen: '#22c55e', orange: '#f59e0b', pink: '#ec4899', lila: '#a855f7', tuerkis: '#14b8a6' };

// Sieben Segmente: a oben, b rechts oben, c rechts unten, d unten, e links unten, f links oben, g Mitte.
const ZIFFER = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const alsStaebe = (gl) => {
  const m = String(gl).replaceAll(' ', '').match(/^(\d)([+-])(\d)=(\d)$/);
  if (!m) return null;
  const s = new Set();
  [m[1], m[3], m[4]].forEach((z, n) => [...ZIFFER[Number(z)]].forEach((x) => s.add(`${n}${x}`)));
  s.add('o-'); if (m[2] === '+') s.add('o|');
  return s;
};
const stimmt = (gl) => { const m = gl.match(/^(\d)([+-])(\d)=(\d)$/); return (m[2] === '+' ? Number(m[1]) + Number(m[3]) : m[1] - m[3]) === Number(m[4]); };
/** Alle richtigen Gleichungen, die durch Umlegen genau eines Hoelzchens entstehen. */
export function loesungen(start) {
  const von = alsStaebe(start); if (!von) return [];
  const aus = [];
  for (let a = 0; a < 10; a++) for (const op of '+-') for (let b = 0; b < 10; b++) for (let c = 0; c < 10; c++) {
    const gl = `${a}${op}${b}=${c}`; if (!stimmt(gl)) continue;
    const zu = alsStaebe(gl);
    if (zu.size === von.size && [...zu].filter((x) => !von.has(x)).length === 1) aus.push(gl);
  }
  return aus;
}

export function pruefeRaetselformat(b) {
  const i = b.inhalt ?? {};
  if (b.vorlage === 'taeuschung') return TAEUSCHUNGEN[i.art] ? [] : [`taeuschung: art eine von ${Object.keys(TAEUSCHUNGEN).join(', ')}.`];
  if (b.vorlage === 'zaehlen') return ZAEHLFARBEN[i.farbe] && Number.isInteger(i.anzahl) && i.anzahl >= 4 && i.anzahl <= 12 ? [] : [`zaehlen: farbe (${Object.keys(ZAEHLFARBEN).join(', ')}) und anzahl 4 bis 12.`];
  const start = String(i.start ?? '').replaceAll(' ', ''); const ziel = String(i.ziel ?? '').replaceAll(' ', '');
  if (!alsStaebe(start) || stimmt(start)) return ['streichholz: start ist eine falsche Gleichung wie 6+4=4.'];
  const alle = loesungen(start);
  if (!alle.includes(ziel)) return [`streichholz: ziel geht nicht mit einem Hölzchen. Möglich: ${alle.join(', ') || 'nichts'}.`];
  return alle.length > 1 && !/mehr als eine Lösung/i.test(b.text ?? '') ? [`streichholz: Es gibt mehrere Lösungen (${alle.join(', ')}). Im Text „mehr als eine Lösung“ sagen.`] : [];
}

const kopf = (text, schrift, id) => `<div id="${id}" class="gross" data-hoehe="240" style="position:absolute;left:72px;right:72px;top:212px;height:240px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:96px;color:${schrift}">${esc(text)}</div>`;
const UHR = '<div id="uhr" style="position:absolute;left:72px;right:150px;top:1580px;height:16px;border-radius:8px;background:rgba(26,43,109,.18);overflow:hidden"><div id="rest" style="height:100%;border-radius:8px;background:#ff8a3d"></div></div>';
const TAKT = `const R = ${JSON.stringify(RZEIT)};
  const basis = (t) => { const v = t < R.ende ? 0 : an(t, R.ende, .6); document.getElementById('rest').style.width = (1 - klemm((t - R.start) / (R.ende - R.start))) * 100 + '%';
    document.getElementById('uhr').style.opacity = 1 - v; const f = document.getElementById('frage'); const a = document.getElementById('antwort');
    if (a) { f.style.opacity = 1 - klemm(v * 2); a.style.opacity = klemm(v * 2 - 1); a.style.transform = 'scale(' + (.7 + .3 * v) + ')'; } return v; };`;
const OHNE = '.rand { display: none; } body { background: none; }';

function streichholz(b, fuss) {
  const i = b.inhalt; const von = alsStaebe(i.start); const zu = alsStaebe(i.ziel);
  const B = 150; const X = [92, 480, 838]; const Y = 800;
  // Mittelpunkt und Drehung (0 = waagerecht) jedes Platzes
  const ort = (s) => {
    if (s === 'o-') return [X[0] + B + 119, Y + B, 0, .72]; if (s === 'o|') return [X[0] + B + 119, Y + B, 90, .72];
    const x = X[Number(s[0])];
    return { a: [x + B / 2, Y, 0], g: [x + B / 2, Y + B, 0], d: [x + B / 2, Y + 2 * B, 0], f: [x, Y + B / 2, 90], b: [x + B, Y + B / 2, 90], e: [x, Y + 1.5 * B, 90], c: [x + B, Y + 1.5 * B, 90] }[s[1]].concat(1);
  };
  const weg = [...von].find((s) => !zu.has(s)); const hin = [...zu].find((s) => !von.has(s));
  const holz = (o, id = '') => `<g ${id} transform="translate(${o[0]} ${o[1]}) rotate(${o[2]}) scale(${o[3]})"><rect x="-64" y="-11" width="128" height="22" rx="6" fill="#e9b872" stroke="#8a5a22" stroke-width="4"/><ellipse cx="62" cy="0" rx="17" ry="15" fill="#e2483d" stroke="#9c2a22" stroke-width="4"/></g>`;
  return dokument(GROESSE.reel, `<div style="position:absolute;inset:0;background:linear-gradient(#cfeaff,#a9d6fb)"></div>
    ${kopf(i.frage ?? 'Leg ein Hölzchen um!', FARBE.tinte, 'frage')}${kopf('So geht’s!', FARBE.tinte, 'antwort')}
    <svg viewBox="0 0 1080 1920" width="1080" height="1920" style="position:absolute;inset:0">${[...von].filter((s) => s !== weg).map((s) => holz(ort(s))).join('')}
      ${holz([724, Y + B - 30, 0, .72])}${holz([724, Y + B + 30, 0, .72])}${holz(ort(weg), 'id="wandert"')}</svg>${UHR}${fuss(FARBE.tinte)}`,
  `${TAKT} const A = ${JSON.stringify(ort(weg))}; const Z = ${JSON.stringify(ort(hin))};
   window.render = (t) => { if (t > 100) t = R.schluss; basis(t); const e = weich(klemm((t - R.ende - .1) / 1.1)); const m = (n) => A[n] + (Z[n] - A[n]) * e; const h = Math.sin(e * Math.PI);
     const wink = t < R.ende ? 0 : 0; document.getElementById('wandert').setAttribute('transform', 'translate(' + m(0) + ' ' + (m(1) - h * 150) + ') rotate(' + (m(2) + wink) + ') scale(' + (m(3) + h * .25) + ')'); };`, OHNE);
}

function taeuschung(b, fuss) {
  const i = b.inhalt; const t = TAEUSCHUNGEN[i.art]; let bild = ''; let skript = '';
  if (i.art === 'laenge') {
    const pfeil = (y, r) => [[240, 1], [840, -1]].map(([x, s]) => `<path class="weg" d="M${x + s * r * 110} ${y - 90} L${x} ${y} L${x + s * r * 110} ${y + 90}" fill="none" stroke="#1a2b6d" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    bild = `<path d="M240 800 H840 M240 1200 H840" stroke="#e2483d" stroke-width="22" stroke-linecap="round"/>${pfeil(800, 1)}${pfeil(1200, -1)}<path class="neu" d="M240 680 V1320 M840 680 V1320" stroke="#0b7a46" stroke-width="9" stroke-dasharray="22 18"/>`;
  } else if (i.art === 'kreise') {
    const kranz = (x, n, r, d) => Array.from({ length: n }, (_, k) => `<circle class="weg" cx="${(x + Math.cos(k / n * 6.2832) * d).toFixed(1)}" cy="${(980 + Math.sin(k / n * 6.2832) * d).toFixed(1)}" r="${r}" fill="#3b82f6"/>`).join('');
    bild = `${kranz(320, 6, 96, 208)}${kranz(810, 9, 30, 128)}<circle id="k1" cx="320" cy="980" r="78" fill="#ff8a3d"/><circle id="k2" cx="810" cy="980" r="78" fill="#ff8a3d"/>`;
    skript = `document.getElementById('k1').setAttribute('cx', 320 + 138 * v); document.getElementById('k2').setAttribute('cx', 810 - 188 * v);`;
  } else if (i.art === 'grau') {
    bild = `<defs><linearGradient id="g"><stop offset="0" stop-color="#111"/><stop offset="1" stop-color="#f4f4f4"/></linearGradient></defs><rect x="60" y="640" width="960" height="700" rx="40" fill="url(#g)"/><rect x="170" y="890" width="200" height="200" fill="#858585"/><rect x="710" y="890" width="200" height="200" fill="#858585"/><rect id="br" x="370" y="890" width="0" height="200" fill="#858585"/>`;
    skript = `document.getElementById('br').setAttribute('width', 341 * v);`;
  } else {
    bild = Array.from({ length: 6 }, (_, n) => { const y = 620 + n * 150; return `<path d="M90 ${y} H990" stroke="#1a2b6d" stroke-width="13"/>${Array.from({ length: 15 }, (_, k) => `<path class="weg" d="M${130 + k * 58 - 26} ${y - (n % 2 ? 46 : -46)} L${130 + k * 58 + 26} ${y + (n % 2 ? 46 : -46)}" stroke="#1a2b6d" stroke-width="10"/>`).join('')}`; }).join('');
  }
  return dokument(GROESSE.reel, `<div style="position:absolute;inset:0;background:linear-gradient(#fff3c9,#ffe39a)"></div>${kopf(i.frage ?? t.frage, FARBE.tinte, 'frage')}${kopf(t.antwort, FARBE.tinte, 'antwort')}
    <svg viewBox="0 0 1080 1920" width="1080" height="1920" style="position:absolute;inset:0"><g id="bild">${bild}</g></svg>${UHR}${fuss(FARBE.tinte)}`,
  `${TAKT} window.render = (t) => { if (t > 100) t = R.schluss; const v = weich(basis(t)); for (const e of alle('.weg')) e.style.opacity = 1 - v; for (const e of alle('.neu')) e.style.opacity = v; ${skript}
    const s = weich(t / .4); document.getElementById('bild').setAttribute('transform', 'translate(540 960) scale(' + (.9 + .1 * s) + ') translate(-540 -960)'); };`, OHNE);
}

function zaehlen(b, formen, fuss, figur, w) {
  const i = b.inhalt; const farbe = ZAEHLFARBEN[i.farbe]; // Gruen und Tuerkis sind auf dem Handy schwer zu unterscheiden, also nie zusammen.
  const andere = Object.entries(ZAEHLFARBEN).filter(([n]) => n !== i.farbe && !(['gruen', 'tuerkis', 'blau'].includes(i.farbe) && ['gruen', 'tuerkis', 'blau'].includes(n))).map(([, f]) => f);
  const plaetze = Array.from({ length: 30 }, (_, n) => n); for (let n = 29; n > 0; n--) { const k = Math.floor(w() * (n + 1)); [plaetze[n], plaetze[k]] = [plaetze[k], plaetze[n]]; }
  const ziele = plaetze.slice(0, i.anzahl).sort((x, y) => x - y);
  const wort = { blau: 'blaue', gruen: 'grüne', orange: 'orange', pink: 'pinke', lila: 'lila', tuerkis: 'türkise' }[i.farbe];
  const fig = Array.from({ length: 30 }, (_, n) => { const k = ziele.indexOf(n); const x = 84 + (n % 5) * 188 + (w() - .5) * 30; const y = 490 + Math.floor(n / 5) * 174 + (w() - .5) * 26;
    return `<div class="f" data-p="${(w() * 6.28).toFixed(2)}" data-k="${k}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">${figur(formen, k >= 0 ? farbe : andere[Math.floor(w() * andere.length)], {}, '')}${k >= 0 ? `<b>${k + 1}</b>` : ''}</div>`; }).join('');
  return dokument(GROESSE.reel, `<div style="position:absolute;inset:0;background:linear-gradient(#fdf1ff,#e9dcff)"></div>${kopf(i.frage ?? `Wie viele ${wort}?`, FARBE.tinte, 'frage')}${kopf(`Es sind ${i.anzahl}!`, FARBE.tinte, 'antwort')}${fig}${UHR}${fuss(FARBE.tinte)}`,
  `${TAKT} const N = ${i.anzahl}; window.render = (t) => { if (t > 100) t = R.schluss; const v = basis(t);
     for (const f of alle('.f')) { const p = Number(f.dataset.p); const k = Number(f.dataset.k); const h = Math.abs(Math.sin(t * 4 + p)) * 44 * (1 - v); const auf = weich((t + .35 - p * .06) / .35);
       f.style.transform = 'translate(' + Math.sin(t * 1.7 + p) * 24 * (1 - v) + 'px,' + -h + 'px) scale(' + auf + ')'; f.style.opacity = k < 0 ? 1 - .84 * v : 1;
       const z = f.querySelector('b'); if (z) { const e = weich((t - R.ende - .2 - k * 1.6 / N) / .2); z.style.opacity = e; z.style.transform = 'scale(' + e + ')'; } } };`,
  `${OHNE} .f { position: absolute; width: 150px; } .f b { position: absolute; left: 39px; top: -22px; width: 72px; height: 72px; border-radius: 50%; background: #fff; border: 6px solid ${FARBE.tinte}; display: grid; place-items: center; font-size: 42px; font-weight: 800; opacity: 0; }`);
}

export const RAETSELFORMATE = ['streichholz', 'taeuschung', 'zaehlen'];
export const raetselformat = (b, formen, fuss, figur, w) => (b.vorlage === 'streichholz' ? streichholz(b, fuss) : b.vorlage === 'taeuschung' ? taeuschung(b, fuss) : zaehlen(b, formen, fuss, figur, w));
export const raetseltoene = () => [...Array.from({ length: 5 }, (_, n) => ({ t: RZEIT.start + n, art: 'tick' })), { t: RZEIT.ende, art: 'geschafft' }];
