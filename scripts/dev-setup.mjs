/* Chuẩn bị môi trường cục bộ: secret giả, migration và dữ liệu mẫu. */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

if (!existsSync('.dev.vars')) writeFileSync('.dev.vars', '');
// Bổ sung biến còn thiếu, kể cả cho tệp cũ. ENVIRONMENT mặc định trong wrangler.jsonc là production.
for (const [name, value] of Object.entries({
  ENVIRONMENT: 'local',
  SESSION_SECRET: 'local-only-session-secret',
  PIN_PEPPER: 'local-only-pin-pepper',
  COUNTER_DEV_TOKEN: 'local-counter',
})) {
  const current = readFileSync('.dev.vars', 'utf8');
  if (!new RegExp(`^${name}=`, 'm').test(current)) {
    const gap = current && !current.endsWith('\n') ? '\n' : '';
    appendFileSync('.dev.vars', `${gap}${name}=${value}\n`);
  }
}
const wrangler = (...args) =>
  execFileSync('npx', ['wrangler', 'd1', ...args, '--local'], {
    stdio: 'inherit',
    env: { ...process.env, CI: 'true' },
  });
wrangler('migrations', 'apply', 'DB');
wrangler('execute', 'DB', '--file', 'seed/dev.sql');
