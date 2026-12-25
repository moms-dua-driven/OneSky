import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const uiDir = path.join(root, 'dist/ui');
mkdirSync(uiDir, { recursive: true });
for (const name of ['index.html', 'styles.css']) {
  copyFileSync(path.join(root, 'src/ui', name), path.join(uiDir, name));
}

// TypeScript emits `export {};` for type-only imports. Classic scripts must not contain it.
for (const file of ['main.js', 'search-panel.js', 'security-dialogs.js']) {
  const uiJs = path.join(uiDir, file);
  writeFileSync(uiJs, readFileSync(uiJs, 'utf8').replace(/\r?\nexport \{\};\r?\n/g, '\n'), 'utf8');
}
