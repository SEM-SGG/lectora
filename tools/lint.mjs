// ESLint über den ganzen Code (Regeln: eslint.config.mjs). Die Teile der Oberfläche (src/ui/) gehören zu einer Funktion und werden deshalb
// zusammengesetzt geprüft; die Meldungen nennen Datei und Zeile des Teils. Aufruf: npm run lint. Exit-Code 1 bei Meldungen.
import path from 'node:path';
import { ESLint } from 'eslint';
import { uiSource } from './quellen.mjs';

const eslint = new ESLint();
const out = [];
for (const r of await eslint.lintFiles(['.'])) for (const m of r.messages) out.push([path.relative(process.cwd(), r.filePath), m.line, m]);
const { code, lines } = uiSource();
for (const r of await eslint.lintText(code, { filePath: 'src/ui.js' })) for (const m of r.messages) { const [f, l] = lines[m.line - 1] || ['src/ui (Rahmen)', m.line]; out.push([f, l, m]); }
for (const [f, l, m] of out) console.log(`${f}:${l}  ${m.message} (${m.ruleId})`);
console.log(out.length ? `ESLint: ${out.length} Meldungen` : 'ESLint: keine Meldungen');
process.exit(out.length ? 1 : 0);
