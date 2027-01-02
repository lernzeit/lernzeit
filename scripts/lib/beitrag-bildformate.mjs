/**
 * Bild-Formate: Das Bild traegt den Beitrag, Text ist hoechstens eine Zeile (31.12.2026).
 *
 *   suchbild  Viele Klecksis, einer ist anders. Sucht man mit, schaut man bis zur Aufloesung.
 *   falten    Papier faltet sich von selbst zu einer Figur, mit dem Falt-Simulator der App (src/lib/falten.ts).
 *   haende    Die 9er-Reihe mit den Fingern: zum Mitmachen, Speichern und Weiterzeigen.
 *
 * Wie in beitrag-vorlagen.mjs ist jedes Bild eine Funktion der Zeit: window.render(t).
 */
import { FARBE, GROESSE, dokument, esc, klecksi, marke } from './beitrag-vorlagen.mjs';
import { RAETSELFORMATE, RZEIT, raetselformat, raetseltoene } from './beitrag-raetselformate.mjs';

/** Woran man den einen erkennt; `alle` und `einer` sind Merkmale fuer figur(). */
export const SUCHMOTIVE = {
  huetchen: { alle: { hut: true }, einer: { hut: false }, frage: 'Wer hat sein Hütchen vergessen?' },
  brille: { alle: {}, einer: { brille: true }, frage: 'Wer trägt eine Brille?' },
  schlaf: { alle: {}, einer: { schlaeft: true }, frage: 'Wer ist eingeschlafen?' },
  blick: { alle: { blick: 1 }, einer: { blick: -1 }, frage: 'Wer schaut woanders hin?' },
  muetze: { alle: { muetze: true }, einer: { muetze: true, bommel: false }, frage: 'Wem fehlt der Bommel?' },
};
export const WELTEN = {
  silvester: { grund: 'radial-gradient(circle at 50% 38%, #27408f 0%, #16235c 55%, #0d1640 100%)', schrift: '#fff', balken: 'rgba(255,255,255,.22)', funken: true },
  winter: { grund: 'linear-gradient(#d9ecff, #f5faff)', schrift: FARBE.tinte, balken: 'rgba(26,43,109,.16)', schnee: true },
  sonne: { grund: 'linear-gradient(#ffe08a, #ffd05c)', schrift: FARBE.tinte, balken: 'rgba(26,43,109,.18)' },
  wiese: { grund: 'linear-gradient(#c8f0cf, #a9e4b6)', schrift: FARBE.tinte, balken: 'rgba(26,43,109,.16)' },
};
// Kurz: Beim ersten Beitrag (31.12.2026) sahen Leute im Schnitt 5 von 12 Sekunden, die Aufloesung kam zu spaet.
export const SUCHZEIT = { start: 0.4, ende: 5.4, schluss: 7.4 };
export const FALTMODELLE = ['hund', 'katze', 'papierschiff', 'hut', 'papierflieger', 'becher'];

const BUNT = ['#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#a855f7', '#14b8a6'];
const HUTFARBEN = ['#ffd54a', '#ff7aa8', '#7ee0ff', '#b7f36b'];

/** Zufall mit festem Startwert: dieselbe Datei ergibt immer dasselbe Bild. */
function wuerfel(text) {
  let s = 2166136261;
  for (const z of text) s = Math.imul(s ^ z.charCodeAt(0), 16777619);
  return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
}

function figur(formen, farbe, m, hutfarbe) {
  const dx = (m.blick ?? 0) * 3.4;
  const auge = (x) => (m.schlaeft
    ? `<path d="M${x - 6} 61 Q${x} 67 ${x + 6} 61" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>`
    : `<circle cx="${x}" cy="61" r="7.6" fill="#fff"/><circle cx="${x + dx}" cy="62" r="4.2" fill="${FARBE.tinte}"/><circle cx="${x + dx + 1.4}" cy="60.4" r="1.3" fill="#fff"/>`);
  const mund = m.schlaeft ? `<ellipse cx="60" cy="77" rx="3.6" ry="3" fill="${FARBE.tinte}"/>`
    : `<path d="M53 72 Q60 72 67 72 Q66 82 60 82 Q54 82 53 72 Z" fill="${FARBE.tinte}"/><path d="M56 78.5 Q60 76 64 78.5 Q62 81.5 60 81.5 Q58 81.5 56 78.5 Z" fill="#ff8fa8"/>`;
  const hut = m.hut ? `<g><path d="M44 31 L59 -10 L76 31 Q60 38 44 31 Z" fill="${hutfarbe}"/><path d="M49.5 17 L69.5 14 M46 27 L74 24" stroke="#fff" stroke-width="4" opacity=".85"/><circle cx="59" cy="-10" r="6.5" fill="#fff"/></g>` : '';
  const muetze = m.muetze ? `<path d="M36 34 Q38 6 60 5 Q82 6 84 34 Z" fill="#e2483d"/><rect x="31" y="28" width="58" height="13" rx="6.5" fill="#fff"/>${m.bommel === false ? '' : '<circle cx="60" cy="0" r="12" fill="#ffc928" stroke="#fff" stroke-width="3"/>'}` : '';
  const brille = m.brille ? `<g fill="none" stroke="${FARBE.tinte}" stroke-width="3.6"><circle cx="50" cy="61" r="11.5"/><circle cx="70" cy="61" r="11.5"/></g>` : '';
  return `<svg viewBox="-6 -22 132 156" style="display:block;overflow:visible" width="100%"><path d="${formen.RUHE}" fill="${farbe}"/>
    <path d="M36 52 Q38 40 48 36" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".4"/>
    <circle cx="38" cy="74" r="4.6" fill="#ffb3c4" opacity=".75"/><circle cx="82" cy="74" r="4.6" fill="#ffb3c4" opacity=".75"/>${auge(50)}${auge(70)}${mund}${brille}${hut}${muetze}</svg>`;
}

const fuss = (farbe) => marke().replace('class="marke"', `class="marke" style="left:72px;top:1610px;color:${farbe}"`);
const OHNE_HEFT = '.rand { display: none; } body { background: none; }';

function suchbild(b, formen) {
  const i = b.inhalt;
  const motiv = SUCHMOTIVE[i.motiv];
  const welt = WELTEN[i.welt ?? 'wiese'];
  const w = wuerfel(b.schluessel);
  const spalten = 6; const zeilen = 7; const zelle = 156; const links = (1080 - spalten * zelle) / 2; const oben = 480;
  // Nie am Rand und nie in der ersten Zeile: Dort findet man ihn sofort.
  const ziel = (2 + Math.floor(w() * (zeilen - 3))) * spalten + 1 + Math.floor(w() * (spalten - 2));
  const alle = Array.from({ length: spalten * zeilen }, (_, n) => {
    const x = links + (n % spalten) * zelle + (w() - .5) * 26 + 10; const y = oben + Math.floor(n / spalten) * zelle + (w() - .5) * 26;
    return `<div class="f" data-p="${(w() * 6.28).toFixed(2)}" ${n === ziel ? 'id="ziel"' : ''} style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">${figur(formen, BUNT[Math.floor(w() * BUNT.length)], n === ziel ? motiv.einer : motiv.alle, HUTFARBEN[Math.floor(w() * HUTFARBEN.length)])}</div>`;
  }).join('');
  const teile = Array.from({ length: 70 }, () => `<i class="k" style="background:${[...HUTFARBEN, ...BUNT][Math.floor(w() * 10)]}" data-x="${(w() - .5).toFixed(3)}" data-v="${(.5 + w() * .5).toFixed(3)}" data-d="${(w() * 9).toFixed(2)}"></i>`).join('');
  const funken = welt.funken ? Array.from({ length: 5 }, (_, n) => {
    const [x, y] = [[150, 250], [930, 330], [540, 1700], [160, 1560], [940, 1520]][n];
    return `<svg class="fw" data-ab="${(n * 1.7).toFixed(1)}" viewBox="-100 -100 200 200" style="position:absolute;left:${x - 190}px;top:${y - 190}px;width:380px">${Array.from({ length: 16 }, (_, s) => `<line x1="0" y1="-30" x2="0" y2="-92" transform="rotate(${s * 22.5})" stroke="${HUTFARBEN[n % 4]}" stroke-width="5" stroke-linecap="round"/>`).join('')}</svg>`;
  }).join('') : '';
  const schnee = welt.schnee ? Array.from({ length: 50 }, () => `<i class="s" data-x="${(w() * 1080).toFixed(0)}" data-y="${(w() * 1920).toFixed(0)}" data-v="${(60 + w() * 90).toFixed(0)}"></i>`).join('') : '';
  return dokument(GROESSE.reel, `
    <div style="position:absolute;inset:0;background:${welt.grund}">${funken}</div>
    <div id="frage" class="gross" data-hoehe="230" style="position:absolute;left:72px;right:72px;top:212px;height:230px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:96px;color:${welt.schrift}">${esc(i.frage ?? motiv.frage)}</div>
    ${alle}${schnee}
    <div id="uhr" style="position:absolute;left:72px;right:150px;top:1580px;height:16px;border-radius:8px;background:${welt.balken};overflow:hidden"><div id="rest" style="height:100%;border-radius:8px;background:#ffd54a"></div></div>
    ${teile}${fuss(welt.schrift)}`,
  `const R = ${JSON.stringify(SUCHZEIT)};
   const z = document.getElementById('ziel'); const zx = 540 - (z.offsetLeft + 71); const zy = 950 - (z.offsetTop + 80);
   window.render = (t) => {
     if (t > 100) t = R.schluss;
     const v = t < R.ende ? 0 : an(t, R.ende, .7);
     for (const f of alle('.f')) {
       const p = Number(f.dataset.p); const dy = Math.sin(t * 3.4 + p) * 7; const dr = Math.sin(t * 2.3 + p * 2) * 5;
       const auf = weich((t + .35 - p * .06) / .35);
       if (f.id === 'ziel') { f.style.zIndex = 5; f.style.transform = 'translate(' + zx * v + 'px,' + (zy * v + dy - Math.abs(Math.sin((t - R.ende) * 5)) * 46 * v) + 'px) scale(' + (auf + 3.1 * v) + ') rotate(' + dr + 'deg)'; }
       else { f.style.transform = 'translateY(' + dy + 'px) scale(' + auf + ') rotate(' + dr + 'deg)'; f.style.opacity = 1 - .86 * v; }
     }
     document.getElementById('rest').style.width = (1 - klemm((t - R.start) / (R.ende - R.start))) * 100 + '%';
     document.getElementById('uhr').style.opacity = 1 - v;
     for (const k of alle('.k')) { const s = t - R.ende; const x = 540 + k.dataset.x * 1500 * weich(s / 1.4); const y = 900 - k.dataset.v * 900 * s + 620 * s * s;
       k.style.opacity = s > 0 && y < 2000 ? 1 : 0; k.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + (s * 300 + k.dataset.d * 60) + 'deg)'; }
     for (const f of alle('.fw')) { const s = ((t + 8.5 - Number(f.dataset.ab)) % 4.2) / 1.5; f.style.opacity = s < 1 ? .8 * (1 - s) : 0; f.style.transform = 'scale(' + (.25 + .85 * weich(s)) + ')'; }
     for (const s of alle('.s')) s.style.transform = 'translate(' + (Number(s.dataset.x) + Math.sin(t + Number(s.dataset.v)) * 22) + 'px,' + ((Number(s.dataset.y) + t * s.dataset.v) % 1920) + 'px)';
   };`, `${OHNE_HEFT} .f { position: absolute; width: 142px; transform-origin: 50% 55%; }
   .k { position: absolute; left: 0; top: 0; width: 22px; height: 30px; border-radius: 5px; z-index: 6; } .s { position: absolute; left: 0; top: 0; width: 14px; height: 14px; border-radius: 50%; background: #fff; }`);
}

// ------------------------------------------------------------------ Falten

const FALTDAUER = { falten: 1.0, knick: .7, umdrehen: .8, neu: .8, malen: .6, fertig: .2 };

/** Zeitplan: [{ab, dauer, schritt, faltung}] und Ende. */
export function faltplan(modell) {
  const plan = []; let t = .5;
  modell.schritte.forEach((s, n) => {
    const teile = s.art === 'falten' ? s.falten.length : 1;
    for (let k = 0; k < teile; k++) { plan.push({ ab: t, dauer: FALTDAUER[s.art] * (teile > 1 ? .75 : 1), schritt: n, faltung: k }); t += plan.at(-1).dauer + .22; }
  });
  return { plan, fertig: t, schluss: Math.ceil((t + 2.4) * 10) / 10 };
}

/** Alle Einzelbilder als Vielecke; gerechnet mit demselben Simulator wie in der App. */
function faltbilder(modell, lib, fps) {
  const { plan, schluss } = faltplan(modell);
  const bilder = [];
  const alsListe = (z) => [...z.flaechen].sort((a, b) => a.z - b.z).map((f) => [f.pts, f.farbig]);
  for (let n = 0; n <= Math.round(schluss * fps); n++) {
    const t = n / fps;
    let z = { flaechen: modell.start, knicke: [], deko: [] }; let bild = null;
    for (const p of plan) {
      const s = modell.schritte[p.schritt];
      const v = Math.max(0, Math.min(1, (t - p.ab) / p.dauer)); const e = v * v * (3 - 2 * v);
      if (v <= 0) break;
      if (v >= 1) {
        if (s.art === 'falten') z = { ...z, flaechen: lib.falten(z.flaechen, s.falten[p.faltung]) }; else z = lib.schrittAnwenden(z, s);
        continue;
      }
      if (s.art === 'falten') {
        const f = s.falten[p.faltung]; const { bleibt, klappe } = lib.aufteilen(z.flaechen, f); const [a, c] = f.achse;
        const teile = [...klappe].sort((x, y) => (e > .5 ? y.z - x.z : x.z - y.z)).map((k) => [k.pts.map((q) => lib.unterwegs(q, a, c, e)), e > .5 ? !k.farbig : k.farbig]);
        const fest = alsListe({ flaechen: bleibt });
        bild = { f: f.hinten ? [...teile, ...fest] : [...fest, ...teile], k: z.knicke, d: z.deko };
      } else if (s.art === 'umdrehen') bild = { f: alsListe(e > .5 ? lib.umdrehen(z) : z), k: [], d: [], x: Math.abs(1 - 2 * e) };
      else { const neu = lib.schrittAnwenden(z, s); bild = s.art === 'neu' ? { f: alsListe(e > .5 ? neu : z), k: [], d: [], x: 1, g: 1 + Math.sin(e * Math.PI) * .12 } : { f: alsListe(neu), k: neu.knicke, d: z.deko }; }
      break;
    }
    bilder.push(bild ?? { f: alsListe(z), k: z.knicke, d: z.deko });
  }
  return bilder;
}

function faltreel(b, formen, lib) {
  const i = b.inhalt; const modell = lib.MODELLE[i.modell];
  const { fertig } = faltplan(modell);
  const farbe = i.farbe ?? '#ff8a3d';
  return dokument(GROESSE.reel, `
    <div style="position:absolute;inset:0;background:${WELTEN[i.welt ?? 'wiese'].grund}"></div>
    <div class="gross" data-hoehe="230" style="position:absolute;left:72px;right:72px;top:212px;height:230px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:100px;color:${WELTEN[i.welt ?? 'wiese'].schrift}">${esc(i.frage)}</div>
    <svg id="papier" viewBox="0 0 200 200" style="position:absolute;left:-90px;top:420px;width:1260px;height:1260px;overflow:visible;filter:drop-shadow(0 22px 26px rgba(20,30,70,.28))"></svg>
    <div id="freude" style="position:absolute;right:150px;top:1500px;opacity:0">${klecksi(formen, 'jubel', 210)}</div>${fuss(WELTEN[i.welt ?? 'wiese'].schrift)}`,
  `const B = ${JSON.stringify(faltbilder(modell, lib, 30), (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))}; const F = ${fertig}; const farbe = ${JSON.stringify(farbe)};
   const deko = (d) => d.typ === 'kreis' ? '<circle cx="' + d.x + '" cy="' + d.y + '" r="' + d.r + '" fill="' + d.farbe + '"/>'
     : d.typ === 'linie' ? '<line x1="' + d.x1 + '" y1="' + d.y1 + '" x2="' + d.x2 + '" y2="' + d.y2 + '" stroke="' + d.farbe + '" stroke-width="' + d.breite + '" stroke-linecap="round"/>'
     : '<path d="' + d.d + '" stroke="' + d.farbe + '" fill="' + (d.fuellung || 'none') + '" stroke-width="' + (d.breite || 2) + '" stroke-linecap="round" stroke-linejoin="round"/>';
   window.render = (t) => {
     if (t > 100) t = (B.length - 1) / 30;
     const z = B[Math.min(B.length - 1, Math.round(t * 30))]; const p = document.getElementById('papier');
     p.innerHTML = z.f.map(([pts, bunt]) => '<polygon points="' + pts.map((q) => q.join(',')).join(' ') + '" fill="' + (bunt ? farbe : '#fffdf6') + '" stroke="rgba(26,43,109,.35)" stroke-width=".9" stroke-linejoin="round"/>').join('')
       + z.k.map(([a, c]) => '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + c[0] + '" y2="' + c[1] + '" stroke="rgba(26,43,109,.4)" stroke-width=".9" stroke-dasharray="4 3"/>').join('') + z.d.map(deko).join('');
     const s = t - F; const wackeln = s > 0 ? Math.sin(s * 9) * 5 * Math.max(0, 1 - s / 2) : 0;
     p.style.transform = 'rotate(' + wackeln + 'deg) scale(' + (z.x ?? 1) * (z.g ?? 1) + ',' + (z.g ?? 1) + ')';
     const f = document.getElementById('freude'); f.style.opacity = an(t, F, .3); f.style.transform = 'translateY(' + (-Math.abs(Math.sin(s * 5)) * 34) + 'px)';
   };`, OHNE_HEFT);
}

// ------------------------------------------------------------------ Haende: 9er-Reihe

export const HAENDEZEIT = { erstes: 1.4, loesung1: 3.6, zweites: 5.8, loesung2: 9.2, schluss: 12 };

function haende(b, formen) {
  const i = b.inhalt; const [eins, zwei] = i.beispiele;
  // Finger von links nach rechts: linke Hand kleiner Finger bis Daumen, rechte Hand Daumen bis kleiner Finger.
  const finger = [[70, 240], [156, 320], [242, 350], [328, 310], [374, 190], [636, 190], [682, 310], [768, 350], [854, 320], [940, 240]];
  const zahl = (n) => `<g class="nr" data-n="${n + 1}"><circle r="31" fill="#fff" stroke="#1a2b6d" stroke-width="5"/><text y="14" text-anchor="middle" font-family="Jakarta" font-weight="800" font-size="40" fill="#1a2b6d">${n + 1}</text></g>`;
  const svg = finger.map(([x, h], n) => {
    const daumen = n === 4 || n === 5; const oben = 900 - h + (daumen ? 100 : 0);
    return `<g ${daumen ? `transform="rotate(${n === 4 ? 21 : -21} ${x + 35} 1040)"` : ''}><g class="finger" data-n="${n + 1}" data-h="${h}"><rect x="${x}" y="${oben}" width="70" height="${h + 90}" rx="35" fill="#ffb98a" stroke="#1a2b6d" stroke-width="7"/></g>
      <g transform="translate(${x + 35} ${oben + (daumen ? 44 : -48)})">${zahl(n)}</g></g>`;
  }).join('');
  return dokument(GROESSE.reel, `
    <div style="position:absolute;inset:0;background:${WELTEN[i.welt ?? 'sonne'].grund}"></div>
    <div class="gross" id="kopf" style="position:absolute;left:60px;right:60px;top:230px;text-align:center;font-size:176px;white-space:nowrap"></div>
    <div style="position:absolute;left:0;top:480px;width:1080px;height:960px"><svg viewBox="0 0 1080 1200" width="1080" height="1200" style="position:absolute;left:0;top:-60px">
      <defs><clipPath id="ueber"><rect x="0" y="0" width="1080" height="1140"/></clipPath></defs><g clip-path="url(#ueber)">${svg}</g><rect x="62" y="850" width="370" height="310" rx="95" fill="#ffb98a" stroke="#1a2b6d" stroke-width="7"/><rect x="648" y="850" width="370" height="310" rx="95" fill="#ffb98a" stroke="#1a2b6d" stroke-width="7"/></svg>
      <div id="zl" class="gross zahl"></div><div id="zr" class="gross zahl"></div></div>${fuss(FARBE.tinte)}
    <div id="freude" style="position:absolute;right:140px;top:1530px;opacity:0">${klecksi(formen, 'jubel', 200)}</div>`,
  `const R = ${JSON.stringify(HAENDEZEIT)}; const X = ${JSON.stringify(finger.map(([x]) => x + 35))}; const A = [${eins}, ${zwei}];
   window.render = (t) => {
     if (t > 100) t = R.loesung2 + 1.5;
     const zweite = t >= R.zweites - .4; const n = zweite ? A[1] : A[0]; const ab = zweite ? R.zweites : R.erstes; const lo = zweite ? R.loesung2 : R.loesung1;
     const knick = an(t, ab + .15, .4) * (!zweite && t > R.zweites - .8 ? 1 - an(t, R.zweites - .8, .3) : 1); const l = an(t, lo, .3);
     for (const f of alle('.finger')) { const m = Number(f.dataset.n) === n ? knick : 0;
       f.style.transform = 'translateY(' + (m * (Number(f.dataset.h) - 20) + (m ? 0 : Math.sin(t * 3 + Number(f.dataset.n)) * 4)) + 'px)'; }
     // Abzaehlen: Die Zahlen erscheinen nacheinander bis zum gesuchten Finger.
     for (const z of alle('.nr')) { const k = Number(z.dataset.n); const auf = weich((t - (ab - .75 + k * .75 / n)) / .15); z.style.opacity = k <= n && l === 0 ? auf : 0; z.style.transform = 'scale(' + (k === n ? 1.25 : 1) * auf + ')'; }
     const zeig = l > 0 && !( !zweite && t > R.zweites - .8);
     document.getElementById('kopf').textContent = t < R.erstes - .3 ? '9er-Reihe?' : n + ' · 9 = ' + (l > 0 ? n * 9 : '?');
     const links = X.slice(0, n - 1); const rechts = X.slice(n); const mitte = (a) => a.reduce((x, y) => x + y, 0) / a.length;
     const zl = document.getElementById('zl'); const zr = document.getElementById('zr');
     zl.textContent = n - 1; zr.textContent = 10 - n; zl.style.left = mitte(links) - 110 + 'px'; zr.style.left = mitte(rechts) - 110 + 'px';
     for (const z of [zl, zr]) { z.style.opacity = zeig ? 1 : 0; z.style.transform = 'scale(' + (zeig ? .6 + .4 * l : .6) + ')'; }
     const f = document.getElementById('freude'); f.style.opacity = zweite ? an(t, R.loesung2, .3) : 0; f.style.transform = 'translateY(' + (-Math.abs(Math.sin((t - R.loesung2) * 5)) * 34) + 'px)';
   };`, `${OHNE_HEFT} .zahl { position: absolute; top: 800px; width: 220px; height: 220px; display: grid; place-items: center; border-radius: 50%; background: ${FARBE.blau}; color: #fff; font-size: 150px; }`);
}

// ------------------------------------------------------------------ Abspann: die Verbindung zu LernZeit

export const ABSPANN = 2.6;
/** Ein Satz, der vom Bild zur App fuehrt. Mit inhalt.abspann aenderbar, mit `false` abschaltbar. */
export const ABSPANNTEXT = {
  suchbild: 'Gut hingeschaut! In LernZeit verdienen Kinder mit Aufgaben Handyzeit.',
  falten: 'Aufgaben lösen, Figuren sammeln, Handyzeit verdienen.',
  streichholz: 'Knobeln lohnt sich: In LernZeit verdienen Kinder damit Handyzeit.',
  taeuschung: 'Zweimal hinschauen lohnt sich. Auch bei Aufgaben in LernZeit.',
  zaehlen: 'Richtig gezählt? In LernZeit verdienen Kinder mit Aufgaben Handyzeit.',
  haende: 'In LernZeit verdienen Kinder mit solchen Aufgaben Handyzeit.',
};

function mitAbspann(blatt, b, formen) {
  if (b.inhalt.abspann === false) return blatt;
  const icon = marke().match(/src="([^"]+)"/)[1];
  const karte = `<div id="abspann" style="position:absolute;inset:0;z-index:50;background:#ffd75e;color:${FARBE.tinte};text-align:center;clip-path:circle(0)">
    <img src="${icon}" alt="" style="position:absolute;left:400px;top:330px;width:280px;height:280px;border-radius:64px;box-shadow:0 20px 50px rgba(0,0,0,.28)">
    <div class="gross" style="position:absolute;left:0;right:0;top:640px;font-size:120px">LernZeit</div>
    <div data-hoehe="330" style="position:absolute;left:100px;right:100px;top:830px;height:330px;font-size:62px;line-height:1.25;font-weight:700;text-wrap:balance">${esc(b.inhalt.abspann ?? ABSPANNTEXT[b.vorlage])}</div>
    <div style="position:absolute;left:130px;right:130px;top:1190px;padding:34px 20px;border-radius:40px;background:${FARBE.blau};color:#fff;font-size:46px;line-height:1.25;font-weight:800">Im App Store und<br>bei Google Play</div>
    <div id="abspannfigur" style="position:absolute;left:430px;top:1400px">${klecksi(formen, 'jubel', 220)}</div></div>`;
  const skript = `<script>{ const vorher = window.render; const D = ${blatt.dauer};
    window.render = (t) => { const s = t > 100 ? -1 : t - D; vorher(s > 0 ? D : t);
      const a = document.getElementById('abspann'); a.style.clipPath = 'circle(' + (s > 0 ? weich(s / .35) * 1200 : 0) + 'px at 540px 950px)';
      document.getElementById('abspannfigur').style.transform = 'translateY(' + (-Math.abs(Math.sin(s * 5)) * 34) + 'px)'; }; }</script>`;
  return { ...blatt, html: blatt.html.replace('</body>', () => `${karte}${skript}</body>`), dauer: blatt.dauer + ABSPANN };
}

export function bildformat(b, formen, falten) {
  return mitAbspann(grundformat(b, formen, falten), b, formen);
}

const grunddauer = (b, falten) => ({ streichholz: RZEIT.schluss, taeuschung: RZEIT.schluss, zaehlen: RZEIT.schluss, suchbild: SUCHZEIT.schluss, haende: HAENDEZEIT.schluss }[b.vorlage] ?? faltplan(falten.MODELLE[b.inhalt.modell]).schluss);

function grundformat(b, formen, falten) {
  if (RAETSELFORMATE.includes(b.vorlage)) return { html: raetselformat(b, formen, fuss, figur, wuerfel(b.schluessel)), groesse: GROESSE.reel, dauer: RZEIT.schluss };
  if (b.vorlage === 'suchbild') return { html: suchbild(b, formen), groesse: GROESSE.reel, dauer: SUCHZEIT.schluss };
  if (b.vorlage === 'haende') return { html: haende(b, formen), groesse: GROESSE.reel, dauer: HAENDEZEIT.schluss };
  return { html: faltreel(b, formen, falten), groesse: GROESSE.reel, dauer: faltplan(falten.MODELLE[b.inhalt.modell]).schluss };
}

export function bildtoene(b, falten) {
  const toene = grundtoene(b, falten);
  if (b.inhalt.abspann === false) return toene;
  return [...toene, { t: grunddauer(b, falten) + .1, art: 'blase' }];
}

function grundtoene(b, falten) {
  if (RAETSELFORMATE.includes(b.vorlage)) return raetseltoene();
  if (b.vorlage === 'suchbild') return [...Array.from({ length: 5 }, (_, n) => ({ t: SUCHZEIT.start + n, art: 'tick' })), { t: SUCHZEIT.ende, art: 'geschafft' }];
  if (b.vorlage === 'haende') return [{ t: HAENDEZEIT.erstes, art: 'blase' }, { t: HAENDEZEIT.loesung1, art: 'geschafft' }, { t: HAENDEZEIT.zweites, art: 'blase' }, ...[0, 1, 2].map((n) => ({ t: HAENDEZEIT.zweites + .5 + n, art: 'tick' })), { t: HAENDEZEIT.loesung2, art: 'geschafft' }];
  const { plan, fertig } = faltplan(falten.MODELLE[b.inhalt.modell]);
  return [...plan.map((p) => ({ t: p.ab + p.dauer * .8, art: 'papier' })), { t: fertig, art: 'geschafft' }];
}
