// Statische Prüfung des Seitencodes (src/) und der Werkzeuge: nur Regeln, die Fehler finden, keine zum Schriftbild.
// Aufruf: npm run lint. Läuft in der Testgruppe «schnell».
const BROWSER = ['window', 'document', 'location', 'navigator', 'performance', 'console', 'fetch', 'atob', 'getComputedStyle', 'devicePixelRatio', 'innerWidth', 'innerHeight',
  'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'addEventListener', 'matchMedia', 'AbortController', 'Blob', 'File', 'URL', 'Worker', 'CSS',
  'DOMParser', 'XMLSerializer', 'Node', 'NodeFilter', 'Element', 'HTMLElement', 'TextDecoder', 'TextEncoder', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'DOMException', 'Response', 'btoa'];
// Bibliotheken, die als eigene Skripte in der Seite stehen (build.mjs)
const LIBS = ['JSZip', 'pdfjsLib', 'PDFLib'];
const NODE = ['process', 'console', 'Buffer', 'URL', 'globalThis'];
const globals = (names) => Object.fromEntries(names.map(n => [n, 'readonly']));
const rules = {
  'no-undef': 'error', 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }], 'no-redeclare': 'error', 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error', 'no-duplicate-case': 'error', 'no-unreachable': 'error', 'no-fallthrough': 'error', 'no-self-assign': 'error', 'no-self-compare': 'error', 'no-const-assign': 'error',
  'no-func-assign': 'error', 'no-invalid-regexp': 'error', 'no-misleading-character-class': 'error', 'no-empty-character-class': 'error', 'no-constant-binary-expression': 'error', 'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error', 'no-unsafe-optional-chaining': 'error', 'no-sparse-arrays': 'error', 'no-irregular-whitespace': 'error', 'no-async-promise-executor': 'error', 'no-loss-of-precision': 'error',
  'use-isnan': 'error', 'valid-typeof': 'error', 'no-eval': 'error', 'no-implied-eval': 'error', 'no-new-func': 'error', 'no-script-url': 'error', 'no-var': 'error'
};
export default [
  // Teile einer Funktion: tools/lint.mjs prüft sie zusammengesetzt als src/ui.js
  { ignores: ['src/ui/**', 'dist*/**', 'test/**'] },
  { files: ['src/**/*.js'], languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: globals([...BROWSER, ...LIBS]) }, rules },
  { files: ['*.mjs', 'tools/**/*.mjs'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals(NODE) }, rules }
];
