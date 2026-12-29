// Quelldateien der Seite in der Reihenfolge, in der sie zusammengesetzt werden. Eine Liste für build.mjs, tools/lint.mjs und test/i18n_test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/** Module, je eine Datei src/<name>.js; danach folgt die Oberfläche (uiSource). update.js nur mit Versionsabfrage. */
export const MODULES = ['lang', 'erlasse', 'modal', 'i18n', 'pdf-ergaenzung', 'parse', 'rules', 'align', 'recheck', 'profile', 'docx-export', 'annot-export', 'ai', 'duties'];
/** Teile der Oberfläche, src/ui/<name>.js. Sie bilden zusammen eine einzige Funktion und teilen sich Zustand und Hilfen: Eine Funktion
    ist in allen Teilen sichtbar, eine Konstante (const, let) beim Laden erst nach ihrem Teil. «start» steht am Schluss. */
export const UI_PARTS = ['kern', 'bausteine', 'befunde', 'status', 'prueflaeufe', 'nachpruefung', 'profil', 'ki', 'ki-formulierung', 'ki-rueckuebersetzung', 'ki-pflichten',
  'ansicht-dokumente', 'ansicht-pruefung', 'ueberarbeiten', 'dokumentansicht', 'ansicht-vergleich', 'ansicht-export', 'rueckmeldung', 'ansicht-kriterien', 'ansicht-anleitung',
  'versionshinweis', 'rahmen', 'ueberarbeiten-tastatur', 'kurzinfo', 'start'];

const HEAD = '/* Oberfläche. Zustand lebt nur in S (Arbeitsspeicher): kein localStorage, kein sessionStorage, keine Netzwerkaufrufe (einzige Ausnahme: die Versionsabfrage der Offline-Ausgabe in src/update.js). */\n'
  + "(function (DP) {\n  'use strict';\n";
const TAIL = '})(globalThis.DP = globalThis.DP || {});\n';

/** Oberfläche als ein Skript. lines: je Zeile des Skripts [Datei, Zeile] der Quelle (für Meldungen). */
export function uiSource() {
  const da = fs.readdirSync(path.join(ROOT, 'src/ui')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3));
  const extra = da.filter(n => !UI_PARTS.includes(n));
  if (extra.length) throw new Error('src/ui/' + extra[0] + '.js steht nicht in UI_PARTS (tools/quellen.mjs)');
  let code = HEAD; const lines = HEAD.split('\n').slice(0, -1).map(() => null);
  for (const n of UI_PARTS) {
    const f = `src/ui/${n}.js`, s = rd(f).replace(/\n*$/, '\n');
    code += s; s.split('\n').slice(0, -1).forEach((_, i) => lines.push([f, i + 1]));
  }
  return { code: code + TAIL, lines };
}
