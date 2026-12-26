# privatemode-ai 1.70.0 (Edgeless Systems GmbH, MIT)

Unveränderte Dateien `errors.js`, `privatemode-ai.js`, `wasm.js`, `wasm_exec.js` aus `dist/` des npm-Pakets
[`privatemode-ai`](https://www.npmjs.com/package/privatemode-ai) (nur die Verweise auf Source-Maps entfernt).
Quelle: https://github.com/edgelesssys/privatemode-public. `wasm_exec.js` stammt aus Go (BSD-Lizenz, The Go Authors).

Nicht als `npm:`-Import, weil das Paket ein 29 MB großes WASM enthält und Supabase höchstens 20 MB je Funktion
annimmt. Das WASM lädt `../sdk-paket.ts` zur Laufzeit (Bucket `ki-notweg`, sonst npm) und prüft die SHA-256-Summe.

Neue Fassung: Dateien ersetzen, in `sdk-paket.ts` Version und Prüfsumme des `.tgz` anpassen (`npm pack`, `sha256sum`).
