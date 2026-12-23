/* Chuẩn bị môi trường cục bộ: secret giả, migration và dữ liệu mẫu. */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

if (!existsSync('.dev.vars')) {
  writeFileSync(
    '.dev.vars',
    'ENVIRONMENT=local\nSESSION_SECRET=local-only-session-secret\nCOUNTER_DEV_TOKEN=local-counter\n',
  );
} // Tệp cũ có thể thiếu ENVIRONMENT; mặc định trong wrangler.jsonc là production.
if (!/^ENVIRONMENT=/m.test(readFileSync('.dev.vars', 'utf8'))) {
  appendFileSync('.dev.vars', '\nENVIRONMENT=local\n');
}
const wrangler = (...args) =>
  execFileSync('npx', ['wrangler', 'd1', ...args, '--local'], {
    stdio: 'inherit',
    env: { ...process.env, CI: 'true' },
  });
wrangler('migrations', 'apply', 'DB');
wrangler('execute', 'DB', '--file', 'seed/dev.sql');
