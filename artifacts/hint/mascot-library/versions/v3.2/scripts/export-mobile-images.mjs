import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assets } from '../preview/hint-assets.js';

// Run after rebuilding the preview artwork. Mobile uses lossless PNG copies
// so WebKit can load each texture without decoding inline WebP data.
const directory = fileURLToPath(new URL('../assets/', import.meta.url));
mkdirSync(directory + 'mobile', { recursive: true });
for (const [name, source] of Object.entries(assets.images)) {
  if (!source.startsWith('data:image/webp;')) continue;
  const input = directory + name + '.webp';
  if (source !== 'data:image/webp;base64,' + readFileSync(input, 'base64')) {
    throw new Error('Rebuild the preview before exporting ' + name);
  }
  execFileSync('dwebp', ['-quiet', input, '-o', directory + 'mobile/' + name + '.png']);
}
