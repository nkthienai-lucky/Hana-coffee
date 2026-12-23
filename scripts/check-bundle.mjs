/* NFR-02: JS trang khách (entry và import tĩnh) dưới 100 KB gzip. */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dir = new URL('../dist/client/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', dir), 'utf8'));
const seen = new Set();
const visit = (key) => {
  if (seen.has(key)) return;
  seen.add(key);
  for (const next of manifest[key].imports ?? []) visit(next);
};
const entries = Object.keys(manifest).filter((k) => manifest[k].isEntry);
if (entries.length === 0) throw new Error('Không thấy entry trong manifest');
entries.forEach(visit);
const bytes = [...seen].reduce(
  (sum, key) => sum + gzipSync(readFileSync(new URL(manifest[key].file, dir))).length,
  0,
);
const kb = (bytes / 1024).toFixed(1);
if (bytes >= 100 * 1024) {
  console.error(`[check-bundle] LỖI: JS trang khách ${kb} KB gzip, giới hạn 100 KB`);
  process.exit(1);
}
console.log(`[check-bundle] OK: JS trang khách ${kb} KB gzip`);
