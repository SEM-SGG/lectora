/* pdf.js 6 setzt Funktionen voraus, die es erst in sehr neuen Browsern gibt (Edge und Chrome ab etwa 145). Verwaltete Arbeitsplätze sind
   oft einige Versionen zurück; ohne diese Ergänzungen liessen sich dort keine PDF-Dateien lesen. Ergänzt wird nur, was fehlt; vorhandene
   Funktionen bleiben unberührt. Die Funktion steht für sich (keine Verweise nach aussen): In der Offline-Ausgabe läuft sie als Text auch
   im Worker, vor pdf.js. test/parser_test.py liest PDF-Dateien mit entfernten Funktionen. Eine neue Version von pdf.js: dort prüfen. */
(function (DP) {
  'use strict';
  DP.pdfErgaenzung = function () {
    const add = (o, name, value) => { if (o && !(name in o)) Object.defineProperty(o, name, { value, writable: true, configurable: true }); };
    // Summe mit Ausgleich der Rundungsfehler (Neumaier): genauer als eine einfache Schleife, für Zeichenbreiten mehr als genug
    add(Math, 'sumPrecise', function (xs) { let s = -0, c = 0; for (const x of xs) { const t = s + x; if (Number.isFinite(t)) c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s; s = t; } return c ? s + c : s; });
    for (const M of [Map, WeakMap]) {
      add(M.prototype, 'getOrInsertComputed', function (k, f) { if (!this.has(k)) this.set(k, f(k)); return this.get(k); });
      add(M.prototype, 'getOrInsert', function (k, v) { if (!this.has(k)) this.set(k, v); return this.get(k); });
    }
    add(Promise, 'withResolvers', function () { const o = {}; o.promise = new this((a, b) => { o.resolve = a; o.reject = b; }); return o; });
    add(Promise, 'try', function (f, ...a) { return new this((ok) => ok(f(...a))); });
    add(URL, 'parse', function (u, base) { try { return new URL(u, base); } catch (e) { return null; } });
    add(Set.prototype, 'intersection', function (o) { const r = new Set(); for (const x of this) if (o.has(x)) r.add(x); return r; });
    add(Uint8Array.prototype, 'toHex', function () { let s = ''; for (const b of this) s += b.toString(16).padStart(2, '0'); return s; });
    add(Uint8Array.prototype, 'toBase64', function () { let s = ''; for (const b of this) s += String.fromCharCode(b); return btoa(s); });
    add(Uint8Array, 'fromBase64', function (t) { return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); });
    if (typeof Response === 'function') add(Response.prototype, 'bytes', async function () { return new Uint8Array(await this.arrayBuffer()); });
  };
  DP.pdfErgaenzung();
})(globalThis.DP = globalThis.DP || {});
