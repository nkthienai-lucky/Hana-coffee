/* Chuẩn bị môi trường cục bộ: secret giả, migration và dữ liệu mẫu. */
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

if (!existsSync('.dev.vars')) {
  writeFileSync(
    '.dev.vars',
    'ENVIRONMENT=local\nSESSION_SECRET=local-only-session-secret\nCOUNTER_DEV_TOKEN=local-counter\n',
  );
}
const wrangler = (...args) =>
  execFileSync('npx', ['wrangler', 'd1', ...args, '--local'], {
    stdio: 'inherit',
    env: { ...process.env, CI: 'true' },
  });
wrangler('migrations', 'apply', 'DB');
wrangler('execute', 'DB', '--file', 'seed/dev.sql');
