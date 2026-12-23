/* Kiểm tài liệu: link nội bộ, Doc ID, mã được nhắc tới phải có định nghĩa, và truy vết FR/BR -> TC. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (['node_modules', '.git', 'dist'].includes(e.name)) return [];
    const path = join(dir, e.name);
    if (e.isDirectory()) return walk(path);
    return e.name.endsWith('.md') ? [path] : [];
  });
}

const files = walk(root).map((abs) => ({
  abs,
  rel: relative(root, abs).replaceAll('\\', '/'),
  text: readFileSync(abs, 'utf8'),
}));
const textOf = (rel) => files.find((f) => f.rel === rel)?.text ?? '';

// 1. Link nội bộ và Doc ID
let links = 0;
for (const { abs, rel, text } of files) {
  if (/^docs\/([^/]+|(specs|adr|research|superpowers\/specs)\/[^/]+)\.md$/.test(rel)) {
    if (!/\|\s*\*\*Doc ID\*\*\s*\|\s*`[^`]+`\s*\|/.test(text)) errors.push(`${rel}: thiếu Doc ID`);
  }
  const status = text.match(/^\|\s*\*\*Trạng thái\*\*\s*\|(.*)\|\s*$/m)?.[1].trim();
  if (/^docs\//.test(rel) && rel !== 'docs/PROJECT_STATE.md' && /\*\*Doc ID\*\*/.test(text)) {
    if (!/^`(DRAFT|IN_REVIEW|APPROVED|DEPRECATED)`$/.test(status ?? '')) {
      errors.push(`${rel}: trạng thái không hợp lệ ${status ?? '(thiếu)'}`);
    }
  }
  const prose = text.replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]+`/g, '');
  for (const [, raw] of prose.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    if (/^([a-z][a-z0-9+.-]*:|#)/i.test(raw)) continue;
    links += 1;
    if (!existsSync(resolve(dirname(abs), raw.split('#')[0]))) errors.push(`${rel}: link hỏng ${raw}`);
  }
}

// 2. Mã phải có định nghĩa: dòng bảng `| **ID** |`, tiêu đề `### ID`, hoặc file ADR
const ID = /\b(?:FR|NFR|BR|UC|TC|R|OD|ADR|HC-[A-Z]+)-\d{2,3}\b/g;
const defined = new Set();
for (const { rel, text } of files) {
  for (const [, id] of text.matchAll(/^\|\s*\*\*([A-Z-]+\d{2,3})\*\*\s*\|/gm)) {
    if (defined.has(id)) errors.push(`${rel}: ${id} được định nghĩa hai lần`);
    defined.add(id);
  }
  for (const [, id] of text.matchAll(/^### ([A-Z]+-\d{2,3})\b/gm)) defined.add(id);
  const adr = rel.match(/^docs\/adr\/(ADR-\d{3})/);
  if (adr) defined.add(adr[1]);
}
for (const { rel, text } of files) {
  for (const id of new Set(text.match(ID) ?? [])) {
    if (!defined.has(id)) errors.push(`${rel}: ${id} chưa được định nghĩa`);
  }
}

// 3. Truy vết: mọi BR có ca kiểm thử; mọi FR có trong ma trận DOC-00
const qa = textOf('docs/specs/qa-and-test-spec.md');
const matrix = textOf('docs/00-glossary-and-conventions.md');
for (const id of defined) {
  if (id.startsWith('BR-') && !qa.includes(id)) errors.push(`SPEC-QA-01: ${id} chưa có TC`);
  if (id.startsWith('FR-') && !matrix.includes(id)) errors.push(`DOC-00: ${id} chưa có trong ma trận`);
}

if (errors.length > 0) {
  console.error(`[validate-docs] LỖI (${errors.length}):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`[validate-docs] OK: ${files.length} file, ${links} link, ${defined.size} mã định danh.`);
