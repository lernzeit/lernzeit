/**
 * Vorlagen fuer Beitraege auf Facebook und Instagram, im Stil der App: eine
 * Seite aus dem Rechenheft, Tinte in Koenigsblau, Randnotiz mit Rotstift,
 * Klecksi als Figur.
 *
 * Jede Seite ist eine Funktion der Zeit: `window.render(t)` setzt das Bild fuer
 * die Sekunde t. Standbilder rufen render(1000) auf, Reels Bild fuer Bild. So
 * ruckelt nichts, egal wie schnell der Rechner ist.
 */
import { readFileSync } from 'node:fs';
import { bildformat, bildtoene } from './beitrag-bildformate.mjs';

export const FARBE = {
  tinte: '#1a2b6d', text: '#3d4763', leise: '#66708a', karo: '#dfe7f7', karoDunkel: '#b8c4e3', heft: '#f3f6fd',
  blau: '#2563eb', gruen: '#0b7a46', gruenHell: '#13c96a', rot: '#d4483b',
};

export const GROESSE = { hoch: { breite: 1080, hoehe: 1350 }, reel: { breite: 1080, hoehe: 1920 } };

const roh = (s) => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
/** Text fuer HTML. Rechnungen, Einheiten und kurze Woerter mit Bindestrich brechen nicht um. */
export const esc = (s) => roh(s)
  .replace(/(\d) (?=[·:+\-−=x] ?[\d?])/g, '$1\u00a0')
  .replace(/([·:+\-−=x]) (?=[\d?])/g, '$1\u00a0')
  .replace(/(\d) (?=[%€°]|(?:kg|g|km|m|cm|l|ml|Uhr|Min\.|Minuten)\b)/g, '$1\u00a0')
  .replace(/[\p{L}\d]+(?:-[\p{L}\d]+)+/gu, (w) => (w.length <= 14 ? `<span style="white-space:nowrap">${w}</span>` : w));
const base64 = (pfad) => readFileSync(new URL(`../../${pfad}`, import.meta.url)).toString('base64');

/** Klecksi als Bild. Umrisse aus src/components/klecksi/formen.ts, Gesichter wie in Klecksi.tsx. */
export function klecksi(formen, stimmung, breite) {
  const koerper = { jubel: formen.JUBEL1, mut: formen.GRUSS1 }[stimmung] ?? formen.RUHE;
  const auge = (x, y = 61, px = x + 1, py = y + 1.5) =>
    `<circle cx="${x}" cy="${y}" r="7" fill="#fff"/><circle cx="${px}" cy="${py}" r="4" fill="${FARBE.tinte}"/><circle cx="${px + 1.4}" cy="${py - 1.5}" r="1.3" fill="#fff"/>`;
  const bogen = (d, w = 3.4) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>`;
  const gesicht = {
    jubel: bogen('M44 62 Q50 55 56 62') + bogen('M64 62 Q70 55 76 62')
      + `<path d="M51 70 Q60 70 69 70 Q68 84 60 84 Q52 84 51 70 Z" fill="${FARBE.tinte}"/><path d="M55 79.5 Q60 76.5 65 79.5 Q63 83.5 60 83.5 Q57 83.5 55 79.5 Z" fill="#ff8fa8"/>`,
    denkt: auge(50, 61, 48, 58) + auge(70, 61, 68, 58) + `<ellipse cx="63" cy="77" rx="3.4" ry="4" fill="${FARBE.tinte}"/>`,
    mut: auge(50) + bogen('M64 62 Q70 66 76 62') + bogen('M53 73 Q60 81 67 73', 3.2),
    froh: auge(50) + auge(70)
      + `<path d="M53 72 Q60 72 67 72 Q66 82 60 82 Q54 82 53 72 Z" fill="${FARBE.tinte}"/><path d="M56 78.5 Q60 76 64 78.5 Q62 81.5 60 81.5 Q58 81.5 56 78.5 Z" fill="#ff8fa8"/>`,
  }[stimmung];
  return `<svg class="klecksi" viewBox="-14 0 148 134" width="${breite}" aria-hidden="true">
    <path d="${koerper}" fill="${FARBE.blau}"/>
    <path d="M36 52 Q38 40 48 36" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".4"/>
    <circle cx="40" cy="73" r="4.6" fill="#ffb3c4" opacity=".75"/><circle cx="80" cy="73" r="4.6" fill="#ffb3c4" opacity=".75"/>
    ${gesicht}</svg>`;
}

export const marke = () => `<div class="marke"><img src="data:image/png;base64,${base64('public/pwa-192x192.png')}" alt=""><span>LernZeit</span></div>`;

const STIL = (g) => `
  @font-face { font-family: Jakarta; font-weight: 200 800; src: url(data:font/woff2;base64,${base64('public/fonts/plus-jakarta-sans-latin-wght-normal.woff2')}) format('woff2'); }
  @font-face { font-family: Hand; src: url(data:font/woff2;base64,${base64('public/fonts/playpen-sans-notiz.woff2')}) format('woff2'); }
  * { box-sizing: border-box; margin: 0; }
  body { width: ${g.breite}px; height: ${g.hoehe}px; overflow: hidden; position: relative; background-color: #fff; color: ${FARBE.tinte};
    font-family: Jakarta, sans-serif; -webkit-font-smoothing: antialiased; font-feature-settings: 'tnum';
    background-image: linear-gradient(to right, ${FARBE.karo} 2px, transparent 2px), linear-gradient(to bottom, ${FARBE.karo} 2px, transparent 2px);
    background-size: 54px 54px; background-position: 26px 26px; }
  .rand { position: absolute; top: 0; bottom: 0; left: 134px; width: 4px; background: ${FARBE.rot}; opacity: .55; }
  .flaeche { position: absolute; left: 188px; right: 72px; }
  .hand { font-family: Hand, cursive; letter-spacing: 0; line-height: 1.22; }
  .rot { color: ${FARBE.rot}; }
  .gross { font-weight: 800; letter-spacing: -.034em; line-height: 1.07; text-wrap: balance; overflow-wrap: break-word; hyphens: manual; }
  .marke { position: absolute; display: flex; align-items: center; gap: 16px; font-weight: 700; font-size: 32px; letter-spacing: -.02em; color: ${FARBE.tinte}; }
  .marke img { width: 52px; height: 52px; border-radius: 13px; }
  .klecksi { display: block; height: auto; overflow: visible; }
  .weiss { background: #fff; }
  .option { display: flex; align-items: center; gap: 30px; background: #fff; border: 4px solid ${FARBE.karoDunkel}; border-radius: 28px; padding: 0 36px; height: 132px;
    font-weight: 700; font-size: 50px; letter-spacing: -.02em; position: relative; }
  .option + .option { margin-top: 26px; }
  .option b { flex: none; width: 66px; height: 66px; border-radius: 50%; border: 4px solid ${FARBE.karoDunkel}; display: grid; place-items: center; font-size: 34px; font-weight: 700; color: ${FARBE.leise}; }
  .option.loesung { border-color: ${FARBE.gruenHell}; background: #ecfbf2; }
  .option.loesung b { border-color: ${FARBE.gruenHell}; background: ${FARBE.gruenHell}; color: #fff; }
  .haken { position: absolute; right: 26px; top: -34px; width: 168px; height: 168px; }
  .haken path { fill: none; stroke: ${FARBE.gruen}; stroke-width: 11; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; }
`;

const HELFER = `
  const klemm = (x) => Math.max(0, Math.min(1, x));
  const weich = (x) => 1 - Math.pow(1 - klemm(x), 3);
  const an = (t, ab, dauer) => weich((t - ab) / dauer);
  const alle = (w) => [...document.querySelectorAll(w)];
  /** Schrift verkleinern, bis der Text in data-hoehe passt. */
  function passeAn() {
    for (const e of alle('[data-hoehe]')) {
      let px = parseFloat(getComputedStyle(e).fontSize);
      while (px > 28 && (e.scrollHeight > Number(e.dataset.hoehe) || e.scrollWidth > e.clientWidth + 1)) { px -= 2; e.style.fontSize = px + 'px'; }
    }
  }
  /** Elemente mit data-ab erscheinen zur angegebenen Sekunde. */
  function erscheinen(t) {
    for (const e of alle('[data-ab]')) {
      const v = an(t, Number(e.dataset.ab), .45);
      e.style.opacity = v; e.style.transform = (e.dataset.drehung ? 'rotate(' + e.dataset.drehung + 'deg) ' : '') + 'translateY(' + (1 - v) * 26 + 'px)';
    }
  }
  window.bereit = document.fonts.ready.then(passeAn);
`;

export const dokument = (g, inhalt, skript, stil = '') => `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>${STIL(g)}${stil}</style></head>
<body><div class="rand"></div>${inhalt}<script>${HELFER}${skript}</script></body></html>`;

const HAKEN = `<svg class="haken" viewBox="0 0 168 168"><path id="haken" pathLength="1" d="M34 92 L70 130 L146 26"/></svg>`;

// ------------------------------------------------------------------ Raetsel

/** Zeiten des Raetsel-Reels in Sekunden. */
export const RAETSEL = { start: 0.8, ende: 6.8, schluss: 11 };

function raetselReel(b, formen) {
  const g = GROESSE.reel;
  const i = b.inhalt;
  const optionen = i.optionen.map((o, n) => `<div class="option" id="o${n}"><b>${'ABC'[n]}</b><span>${esc(o)}</span>${n === i.richtig ? HAKEN : ''}</div>`).join('');
  return dokument(g, `
    <div class="flaeche" style="top:292px">
      <div class="hand rot" style="font-size:58px;transform:rotate(-2deg);transform-origin:left">${esc(i.oben)}</div>
      <div style="font-size:36px;font-weight:600;color:${FARBE.leise};margin-top:14px">${esc(i.fach ?? '')}</div>
    </div>
    <div class="flaeche" style="top:470px;height:320px;display:flex;align-items:center"><div class="gross" data-hoehe="320" style="font-size:150px;width:100%">${esc(i.frage)}</div></div>
    <div class="flaeche" style="top:1010px">${optionen}</div>
    <div class="flaeche" id="bahn" style="top:826px;height:150px">
      <svg width="820" height="150" viewBox="0 0 820 150" style="position:absolute;inset:0;overflow:visible"><path d="M8 126 H812" stroke="${FARBE.karoDunkel}" stroke-width="10" stroke-linecap="round"/><path id="strich" d="M8 126 H812" stroke="${FARBE.blau}" stroke-width="10" stroke-linecap="round"/></svg>
      <div id="laeufer" style="position:absolute;top:0;left:0">${klecksi(formen, 'denkt', 132)}</div>
      <div id="springer" style="position:absolute;top:-34px;right:0;opacity:0">${klecksi(formen, 'jubel', 168)}</div>
    </div>
    <div class="flaeche hand" id="erklaerung" data-hoehe="150" style="top:1490px;height:150px;font-size:46px;color:${FARBE.gruen}">${esc(i.erklaerung)}</div>
    ${marke().replace('class="marke"', 'class="marke" style="left:188px;top:1660px"')}`,
  `const R = ${JSON.stringify({ ...RAETSEL, richtig: i.richtig })};
   window.render = (t) => {
     const lauf = klemm((t - R.start) / (R.ende - R.start));
     const aufgeloest = t >= R.ende;
     document.getElementById('laeufer').style.transform = 'translateX(' + (lauf * 688) + 'px) translateY(' + (-Math.abs(Math.sin(t * 5.2)) * 12) + 'px)';
     document.getElementById('laeufer').style.opacity = aufgeloest ? 0 : 1;
     document.getElementById('strich').setAttribute('d', 'M8 126 H' + (8 + lauf * 804));
     const s = document.getElementById('springer'); s.style.opacity = aufgeloest ? 1 : 0;
     s.style.transform = 'translateY(' + (-Math.abs(Math.sin((t - R.ende) * 5)) * 30 * Math.max(0, 1 - (t - R.ende) / 2.2)) + 'px)';
     alle('.option').forEach((o, n) => { o.classList.toggle('loesung', aufgeloest && n === R.richtig); o.style.opacity = aufgeloest && n !== R.richtig ? 1 - .62 * an(t, R.ende, .3) : 1; });
     const h = document.getElementById('haken'); h.style.strokeDashoffset = 1 - an(t, R.ende + .1, .5); h.style.opacity = aufgeloest ? 1 : 0;
     const e = document.getElementById('erklaerung'); e.style.opacity = an(t, R.ende + .6, .5);
   };`);
}

function raetselBlatt(b, formen, blatt) {
  const g = GROESSE.hoch;
  const i = b.inhalt;
  const loesung = blatt === 2;
  const optionen = i.optionen.map((o, n) => `<div class="option${loesung && n === i.richtig ? ' loesung' : ''}" style="${loesung && n !== i.richtig ? 'opacity:.38' : ''}"><b>${'ABC'[n]}</b><span>${esc(o)}</span>${loesung && n === i.richtig ? HAKEN : ''}</div>`).join('');
  return dokument(g, `
    <div class="flaeche" style="top:84px">
      <div class="hand rot" style="font-size:54px;transform:rotate(-2deg);transform-origin:left">${loesung ? 'Lösung' : esc(i.oben)}</div>
      <div style="font-size:34px;font-weight:600;color:${FARBE.leise};margin-top:12px">${esc(i.fach ?? '')}</div>
    </div>
    <div class="flaeche" style="top:236px;height:330px;display:flex;align-items:center"><div class="gross" data-hoehe="330" style="font-size:150px;width:100%">${esc(i.frage)}</div></div>
    <div class="flaeche" style="top:606px">${optionen}</div>
    ${loesung
      ? `<div class="flaeche hand" data-hoehe="150" style="top:1086px;height:150px;font-size:44px;color:${FARBE.gruen};right:250px">${esc(i.erklaerung)}</div>`
      : `<div class="flaeche hand" style="top:1112px;font-size:46px;color:${FARBE.tinte}">Lösung auf Seite 2</div>`}
    <div style="position:absolute;right:58px;bottom:64px">${klecksi(formen, loesung ? 'jubel' : 'denkt', 190)}</div>
    ${marke().replace('class="marke"', 'class="marke" style="left:188px;bottom:64px"')}`, 'window.render = () => {};');
}

// ------------------------------------------------------------------ Tipps

function tippsBlatt(b, formen, blatt) {
  const g = GROESSE.hoch;
  const i = b.inhalt;
  const letztes = i.punkte.length + 2;
  const zaehler = `<div style="position:absolute;right:72px;top:92px;font-size:32px;font-weight:600;color:${FARBE.leise}">${blatt} von ${letztes}</div>`;
  const unten = marke().replace('class="marke"', 'class="marke" style="left:188px;bottom:64px"');
  if (blatt === 1) {
    return dokument(g, `${zaehler}
      <div class="flaeche hand rot" style="top:84px;font-size:54px;transform:rotate(-2deg);transform-origin:left">${esc(i.oben ?? '')}</div>
      <div class="flaeche" style="top:210px;height:640px;display:flex;align-items:center"><div class="gross" data-hoehe="640" style="font-size:128px;width:100%">${esc(i.titel)}</div></div>
      <div style="position:absolute;right:70px;bottom:64px">${klecksi(formen, i.stimmung ?? 'mut', 330)}</div>${unten}`, 'window.render = () => {};');
  }
  if (blatt === letztes) {
    const liste = i.punkte.map((p) => `<li><svg viewBox="0 0 60 60" width="58"><rect x="5" y="9" width="44" height="44" rx="8" fill="#fff" stroke="${FARBE.tinte}" stroke-width="4"/><path d="M15 32 L26 43 L54 8" fill="none" stroke="${FARBE.gruen}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${esc(p.titel)}</span></li>`).join('');
    return dokument(g, `${zaehler}
      <div class="flaeche hand rot" style="top:84px;font-size:54px;transform:rotate(-2deg);transform-origin:left">Zum Speichern</div>
      <ul class="flaeche" id="liste" data-hoehe="720" style="top:226px;list-style:none;padding:0;font-size:52px;font-weight:700;letter-spacing:-.02em;line-height:1.18">${liste}</ul>
      <div class="flaeche hand" data-hoehe="150" style="top:1010px;height:150px;right:330px;font-size:44px;color:${FARBE.tinte}">${esc(i.schluss ?? '')}</div>
      <div style="position:absolute;right:64px;bottom:64px">${klecksi(formen, 'jubel', 236)}</div>${unten}`, 'window.render = () => {};',
    '#liste li { display: flex; gap: 28px; align-items: flex-start; } #liste li + li { margin-top: 40px; } #liste svg { flex: none; overflow: visible; }');
  }
  const p = i.punkte[blatt - 2];
  return dokument(g, `${zaehler}
    <div class="hand rot" style="position:absolute;left:0;width:134px;text-align:center;top:236px;font-size:96px;line-height:1">${blatt - 1}.</div>
    <div class="flaeche" style="top:232px">
      <div class="gross" data-hoehe="330" style="font-size:98px">${esc(p.titel)}</div>
      <div data-hoehe="470" style="font-size:50px;line-height:1.42;font-weight:500;color:${FARBE.text};margin-top:48px;text-wrap:pretty">${esc(p.text)}</div>
    </div>
    ${i.quelle && blatt === letztes - 1 ? `<div class="flaeche" style="bottom:150px;right:300px;font-size:27px;line-height:1.35;color:${FARBE.leise}">${esc(i.quelle)}</div>` : ''}${unten}
    <div style="position:absolute;right:70px;bottom:64px">${klecksi(formen, blatt % 2 ? 'mut' : 'froh', 150)}</div>`, 'window.render = () => {};');
}

// ------------------------------------------------------------------ Satz

function satzBlatt(b, formen) {
  const g = GROESSE.hoch;
  const i = b.inhalt;
  return dokument(g, `
    ${i.oben ? `<div class="flaeche" style="top:96px;font-size:36px;font-weight:600;color:${FARBE.leise}">${esc(i.oben)}</div>` : ''}
    <div class="flaeche" style="top:190px;height:640px;display:flex;align-items:center"><div class="gross" data-hoehe="640" style="font-size:122px;width:100%">${esc(i.satz)}</div></div>
    ${i.notiz ? `<div class="flaeche hand rot" data-hoehe="200" style="top:890px;height:200px;right:380px;font-size:60px;transform:rotate(-3deg);transform-origin:left top">${esc(i.notiz)}</div>` : ''}
    ${i.quelle ? `<div class="flaeche" style="bottom:150px;right:400px;font-size:27px;line-height:1.35;color:${FARBE.leise}">${esc(i.quelle)}</div>` : ''}
    <div style="position:absolute;right:66px;bottom:64px">${klecksi(formen, i.stimmung ?? 'froh', 300)}</div>
    ${marke().replace('class="marke"', 'class="marke" style="left:188px;bottom:64px"')}`, 'window.render = () => {};');
}

// ------------------------------------------------------------------ Chat

/** Sekunden, zu denen die Nachrichten erscheinen: laengere Texte brauchen laenger zum Lesen. */
export function chatZeiten(nachrichten) {
  const zeiten = [];
  let t = 0.15;
  for (const [n, x] of nachrichten.entries()) {
    zeiten.push(Math.round(t * 100) / 100);
    t += Math.min(2.6, 0.95 + x.text.length * 0.028) + (n === nachrichten.length - 2 ? 0.5 : 0);
  }
  return { zeiten, schluss: Math.ceil((t + 1.6) * 10) / 10 };
}

function chatBlatt(b, formen, reel) {
  const g = reel ? GROESSE.reel : GROESSE.hoch;
  const i = b.inhalt;
  const { zeiten } = chatZeiten(i.nachrichten);
  const blasen = i.nachrichten.map((n, k) => `<div class="blase ${n.von}" data-ab="${zeiten[k]}"><small>${n.von === 'kind' ? 'Kind' : 'Eltern'}</small>${esc(n.text)}</div>`).join('');
  const oben = reel ? 286 : 80;
  const hoehe = reel ? 1090 : 880;
  return dokument(g, `
    <div class="flaeche hand rot" style="top:${oben}px;font-size:56px;transform:rotate(-2deg);transform-origin:left">${esc(i.oben ?? '')}</div>
    <div class="flaeche" id="verlauf" data-hoehe="${hoehe}" style="top:${oben + 116}px;font-size:50px">${blasen}</div>
    <div data-ab="${zeiten.at(-1) + 0.7}" style="position:absolute;right:${reel ? 120 : 66}px;${reel ? 'top:1490px' : 'bottom:64px'}">${klecksi(formen, i.stimmung ?? 'mut', 210)}</div>
    ${i.notiz ? `<div class="flaeche hand" data-ab="${zeiten.at(-1) + 0.9}" data-hoehe="120" style="${reel ? 'top:1510px' : 'bottom:150px'};right:360px;font-size:46px;color:${FARBE.tinte}">${esc(i.notiz)}</div>` : ''}
    ${marke().replace('class="marke"', `class="marke" style="left:188px;${reel ? 'top:1660px' : 'bottom:64px'}"`)}`,
  'window.render = (t) => erscheinen(t);', `
    #verlauf { display: flex; flex-direction: column; gap: .52em; }
    .blase { max-width: 84%; padding: .42em .62em .5em; border-radius: .72em; font-weight: 600; line-height: 1.24; letter-spacing: -.015em; text-wrap: pretty; }
    .blase small { display: block; font-size: .5em; font-weight: 600; letter-spacing: 0; margin-bottom: .3em; opacity: .72; }
    .kind { align-self: flex-start; background: #fff; border: 4px solid ${FARBE.karoDunkel}; border-bottom-left-radius: .16em; }
    .eltern { align-self: flex-end; background: ${FARBE.blau}; color: #fff; border: 4px solid ${FARBE.blau}; border-bottom-right-radius: .16em; }`);
}

/** Vorlagen, in denen das Bild den Beitrag traegt (beitrag-bildformate.mjs). */
export const BILDFORMATE = ['suchbild', 'falten', 'haende', 'streichholz', 'taeuschung', 'zaehlen'];

/** Alle Blaetter eines Beitrags: [{html, groesse, reel, dauer}] */
export function blaetter(b, formen, falten) {
  if (BILDFORMATE.includes(b.vorlage)) return [bildformat(b, formen, falten)];
  const bild = (html) => ({ html, groesse: GROESSE.hoch });
  if (b.vorlage === 'raetsel' && b.format === 'reel') return [{ html: raetselReel(b, formen), groesse: GROESSE.reel, dauer: RAETSEL.schluss }];
  if (b.vorlage === 'raetsel') return [1, 2].map((n) => bild(raetselBlatt(b, formen, n)));
  if (b.vorlage === 'tipps') return Array.from({ length: b.inhalt.punkte.length + 2 }, (_, n) => bild(tippsBlatt(b, formen, n + 1)));
  if (b.vorlage === 'satz') return [bild(satzBlatt(b, formen))];
  if (b.format === 'reel') return [{ html: chatBlatt(b, formen, true), groesse: GROESSE.reel, dauer: chatZeiten(b.inhalt.nachrichten).schluss }];
  return [bild(chatBlatt(b, formen, false))];
}

/** Zeitpunkte fuer Toene: [{t, art}] mit art = tick | geschafft | blase | papier */
export function toene(b, falten) {
  if (BILDFORMATE.includes(b.vorlage)) return bildtoene(b, falten);
  if (b.vorlage === 'raetsel') {
    const ticks = [];
    for (let t = RAETSEL.start; t < RAETSEL.ende - 0.1; t += 1) ticks.push({ t, art: 'tick' });
    return [...ticks, { t: RAETSEL.ende, art: 'geschafft' }];
  }
  if (b.vorlage === 'chat') return chatZeiten(b.inhalt.nachrichten).zeiten.map((t) => ({ t: t + 0.05, art: 'blase' }));
  return [];
}
