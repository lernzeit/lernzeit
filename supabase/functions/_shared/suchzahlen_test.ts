import { assertEquals, assertRejects } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import { adressen, holeSuchzahlen, waehleProperty, zeitraeume, zugang } from './suchzahlen.ts';

Deno.test('suchzahlen: Zeitraeume sind gleich lang und ueberschneiden sich nicht', () => {
  assertEquals(zeitraeume(new Date('2027-01-31T03:41:00Z')), { jetzt: { von: '2027-01-01', bis: '2027-01-28' }, davor: { von: '2026-12-04', bis: '2026-12-31' } });
});

Deno.test('suchzahlen: nur freigegebene LernZeit-Property', () => {
  assertEquals(waehleProperty([{ siteUrl: 'https://lernzeit.app/' }, { siteUrl: 'sc-domain:lernzeit.app' }]), 'sc-domain:lernzeit.app');
  assertEquals(waehleProperty([{ siteUrl: 'https://lernzeit.app/', permissionLevel: 'siteUnverifiedUser' }, { siteUrl: 'https://andere.de/' }]), null);
});

Deno.test('suchzahlen: nur eigene Adressen aus der Sitemap', () => {
  assertEquals(adressen('<loc>https://lernzeit.app/preise</loc><loc>https://andere.de/x</loc>'), ['https://lernzeit.app/preise']);
});

Deno.test('suchzahlen: Anmeldung mit unterschriebenem Ausweis', async () => {
  const paar = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', paar.privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----\n`;
  let ausweis = '';
  const holen = ((_: string, i: RequestInit) => { ausweis = (i.body as URLSearchParams).get('assertion')!; return Promise.resolve(new Response('{"access_token":"t"}')); }) as unknown as typeof fetch;
  assertEquals(await zugang(JSON.stringify({ client_email: 'a@b', private_key: pem }), new Date(), holen), 't');
  const [k, p, s] = ausweis.split('.');
  const sig = Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
  assertEquals(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', paar.publicKey, sig, new TextEncoder().encode(`${k}.${p}`)), true);
});

Deno.test('suchzahlen: Abruf fasst zusammen, KI-Antworten getrennt; eine kaputte Seite stoert nicht', async () => {
  const holen = ((url: string, i?: RequestInit) => {
    if (url.endsWith('/sites')) return Promise.resolve(new Response('{"siteEntry":[{"siteUrl":"sc-domain:lernzeit.app","permissionLevel":"siteRestrictedUser"}]}'));
    if (url.includes('inspect')) return Promise.resolve(new Response('{}', { status: 500 }));
    const b = JSON.parse(String(i!.body));
    return Promise.resolve(new Response(JSON.stringify({ rows: [{ keys: b.dimensions.length ? ['x'] : undefined, clicks: b.scope === 'generativeAi' ? 2 : 5, impressions: 10, ...(b.scope === 'generativeAi' ? {} : { position: 7.64 }) }] })));
  }) as unknown as typeof fetch;
  const r = await holeSuchzahlen('t', new Date('2027-01-31T03:41:00Z'), '<loc>https://lernzeit.app/</loc>', holen);
  assertEquals(r.daten.gesamt.jetzt, { name: 'gesamt', klicks: 5, gezeigt: 10, position: 7.6 });
  assertEquals(r.daten.ki_antworten.jetzt, { name: 'gesamt', klicks: 2, gezeigt: 10 });
  assertEquals(r.daten.index, [{ seite: 'https://lernzeit.app/', stand: 'nicht abrufbar' }]);
});

Deno.test('suchzahlen: ohne Freigabe klare Kennung', async () => {
  await assertRejects(() => holeSuchzahlen('t', new Date(), '', (() => Promise.resolve(new Response('{}'))) as unknown as typeof fetch), Error, 'keine_freigabe');
});

Deno.test('Schluessel: auch mit echten Zeilenumbruechen, BOM oder doppelt maskiert lesbar', async () => {
  const paar = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const roh = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8', paar.privateKey))));
  const gut = JSON.stringify({ type: 'service_account', private_key: `-----BEGIN PRIVATE KEY-----\n${roh.replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----\n`, client_email: 'a@b.iam.gserviceaccount.com' }, null, 2);
  const antwort = (() => Promise.resolve(new Response('{"access_token":"t"}'))) as unknown as typeof fetch;
  for (const text of [gut, '\uFEFF' + gut, gut.replaceAll('\\n', '\n'), gut.replaceAll('\\n', '\\\\n'), `'${gut}'`, JSON.stringify(gut), gut.replaceAll('\\n', 'n')]) {
    if (await zugang(text, new Date(), antwort) !== 't') throw new Error('nicht gelesen');
  }
  for (const [text, grund] of [['abc', 'schluessel_ohne_adresse'], ['{"client_email":"a@b"}', 'schluessel_ohne_schluessel'], ['{"client_email":"a@b","private_key":"-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----"}', 'schluessel_unvollstaendig']]) {
    let m = ''; try { await zugang(text, new Date(), antwort); } catch (e) { m = (e as Error).message; }
    if (m !== grund) throw new Error(`${grund} erwartet, war ${m}`);
  }
});
