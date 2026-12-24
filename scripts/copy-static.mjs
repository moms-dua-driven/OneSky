import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
mkdirSync(path.join(root, 'dist/ui'), { recursive: true });
for (const name of ['index.html', 'styles.css']) {
  copyFileSync(path.join(root, 'src/ui', name), path.join(root, 'dist/ui', name));
}
