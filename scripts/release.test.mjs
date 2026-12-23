import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { checkHealth } from './check-health.mjs';
import {
  REQUIRED_CHECKS,
  checkRelease,
  requireChecks,
  requireNewer,
  requireNotOlderThanLive,
  requireReviewers,
} from './release-check.mjs';

const respond = (version) => async () => Response.json({ version, db: 'ok' });
const fast = { attempts: 2, delayMs: 0 };

test('health đúng phiên bản thì qua', async () => {
  await checkHealth('https://x.test', '0.1.0+abc1234', {
    ...fast,
    fetch: respond('0.1.0+abc1234'),
  });
});

test('health còn bản cũ thì thất bại', async () => {
  await assert.rejects(
    checkHealth('https://x.test', '0.1.0+abc1234', { ...fast, fetch: respond('0.1.0') }),
    /0\.1\.0\+abc1234/,
  );
});

test('health lỗi mạng rồi hồi lại thì qua', async () => {
  let calls = 0;
  const flaky = async () => {
    calls += 1;
    if (calls === 1) throw new Error('ECONNRESET');
    return Response.json({ version: 'v', db: 'ok' });
  };
  await checkHealth('https://x.test', 'v', { ...fast, fetch: flaky });
});

test('deploy staging thiếu secret thì đỏ', () => {
  const run = spawnSync('bash', ['scripts/deploy-staging.sh'], {
    env: { PATH: process.env.PATH, CLOUDFLARE_API_TOKEN: 'x' },
    encoding: 'utf8',
  });
  assert.equal(run.status, 1);
  assert.match(run.stdout + run.stderr, /::error::.*CLOUDFLARE_ACCOUNT_ID/);
});

test('không đọc được commit thì release_version thất bại', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hc-'));
  writeFileSync(join(dir, 'package.json'), '{"version":"0.1.0"}');
  const lib = resolve('scripts/deploy-lib.sh');
  const run = spawnSync('bash', ['-c', 'source "$1"; v="$(release_version)"', 'bash', lib], {
    cwd: dir,
    env: { PATH: process.env.PATH },
  });
  rmSync(dir, { recursive: true, force: true });
  assert.notEqual(run.status, 0);
});

const release = {
  tag: 'v0.1.0',
  packageVersion: '0.1.0',
  changelog:
    '# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-12-23\n\n- Bản đầu.\n\n## [0.0.1]\n\n- Cũ.\n',
  wranglerConfig: { d1_databases: [{ binding: 'DB', database_id: 'b38a88fb-ac24' }] },
};

test('tag hợp lệ thì lấy đúng mục changelog', () => {
  assert.deepEqual(checkRelease(release), { version: '0.1.0', notes: '- Bản đầu.' });
});

test('tag sai dạng, lệch phiên bản hoặc thiếu changelog thì từ chối', () => {
  assert.throws(() => checkRelease({ ...release, tag: '0.1.0' }), /vX\.Y\.Z/);
  assert.throws(() => checkRelease({ ...release, tag: 'v0.2.0' }), /package\.json/);
  assert.throws(() => checkRelease({ ...release, changelog: '## [Unreleased]\n' }), /CHANGELOG/);
});

test('D1 production chưa tạo thì từ chối', () => {
  const wranglerConfig = {
    d1_databases: [{ binding: 'DB', database_id: '00000000-0000-0000-0000-000000000000' }],
  };
  assert.throws(() => checkRelease({ ...release, wranglerConfig }), /D1 production/);
});

test('mọi cổng CI phải xanh', () => {
  const green = REQUIRED_CHECKS.map((name) => ({ name, conclusion: 'success' }));
  requireChecks(green);
  assert.throws(() => requireChecks(green.slice(1)), /Docs & Spec/);
  assert.throws(() => requireChecks([...green, { name: 'E2E', conclusion: 'failure' }]), /E2E/);
});

test('environment production phải có người duyệt', () => {
  requireReviewers({ protection_rules: [{ type: 'required_reviewers', reviewers: [{}] }] });
  assert.throws(() => requireReviewers({ protection_rules: [] }), /người duyệt/);
});

test('run bị skipped không chặn commit đã xanh, nhưng chỉ skipped thì chưa đủ', () => {
  const green = REQUIRED_CHECKS.map((name) => ({ name, conclusion: 'success' }));
  requireChecks([...green, { name: 'Deploy staging', conclusion: 'skipped' }]);
  const onlySkipped = green.map((r) => ({ ...r, conclusion: 'skipped' }));
  assert.throws(() => requireChecks(onlySkipped), /chưa xanh CI/);
});

test('không phát hành tag cũ hơn bản đã phát hành cao nhất', () => {
  const published = (...tags) => tags.map((tag_name) => ({ tag_name, draft: false }));
  requireNewer('0.10.0', published('v0.9.0'));
  requireNewer('0.1.0', []);
  requireNewer('0.1.0', published('m0-demo'));
  requireNewer('0.2.0', [{ tag_name: 'v0.3.0', draft: true }]);
  assert.throws(() => requireNewer('0.9.0', published('v0.2.0', 'v0.10.0')), /v0\.10\.0/);
  assert.throws(() => requireNewer('0.9.0', published('v0.9.0')), /mới hơn/);
});

test('mục changelog rỗng ở cuối file thì từ chối', () => {
  assert.throws(() => checkRelease({ ...release, changelog: '## [0.1.0]' }), /CHANGELOG/);
});

test('không đè bản đang chạy bằng tag cũ hơn', () => {
  assert.throws(() => requireNotOlderThanLive('0.1.0', 'abc1234def', '0.2.0+999'), /đang chạy/);
  assert.throws(() => requireNotOlderThanLive('0.2.0', 'abc1234def', '0.2.0+999'), /đang chạy/);
  assert.throws(() => requireNotOlderThanLive('0.2.0', 'abc', 'hỏng'), /không đọc được/);
  requireNotOlderThanLive('0.2.0', 'abc1234def', '0.2.0+abc1234'); // chạy lại đúng commit
  requireNotOlderThanLive('0.10.0', 'abc1234def', '0.9.0+999');
});

function releaseTarget(input, { tagged = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hc-'));
  const git = (...args) =>
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd: dir,
      encoding: 'utf8',
    }).stdout.trim();
  git('init', '-q');
  writeFileSync(join(dir, 'package.json'), '{"version":"0.2.0"}');
  git('add', '-A');
  git('commit', '-qm', 'a');
  const first = git('rev-parse', 'HEAD');
  if (tagged) git('tag', '-a', 'v0.2.0', '-m', 'v0.2.0');
  git('commit', '-qm', 'b', '--allow-empty');
  const head = git('rev-parse', 'HEAD');
  const run = spawnSync('bash', [resolve('scripts/release-target.sh'), input], {
    cwd: dir,
    encoding: 'utf8',
  });
  rmSync(dir, { recursive: true, force: true });
  return { run, first, head };
}

test('bỏ trống tag thì lấy phiên bản trong package.json ở commit đang chạy', () => {
  const { run, head } = releaseTarget('');
  assert.equal(run.stdout, `tag=v0.2.0\nsha=${head}\n`);
});

test('tag đã có thì dùng đúng commit của tag', () => {
  const { run, first } = releaseTarget('', { tagged: true });
  assert.equal(run.stdout, `tag=v0.2.0\nsha=${first}\n`);
});

test('tag sai dạng thì dừng, không in gì ra output', () => {
  const { run } = releaseTarget('v1\nsha=abc');
  assert.notEqual(run.status, 0);
  assert.equal(run.stdout, '');
});

function publish({ tagAt, ghStatus = 0 }) {
  const dir = mkdtempSync(join(tmpdir(), 'hc-'));
  const git = (...args) =>
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd: dir,
      encoding: 'utf8',
    }).stdout.trim();
  git('init', '-q');
  git('commit', '-qm', 'a', '--allow-empty');
  const other = git('rev-parse', 'HEAD');
  git('commit', '-qm', 'b', '--allow-empty');
  const sha = git('rev-parse', 'HEAD');
  if (tagAt) git('tag', '-a', 'v0.2.0', '-m', 'v0.2.0', tagAt === 'sha' ? sha : other);
  writeFileSync(join(dir, 'gh'), `#!/bin/sh\necho "gh $*"\nexit ${ghStatus}\n`, { mode: 0o755 });
  const run = spawnSync('bash', [resolve('scripts/release-publish.sh')], {
    cwd: dir,
    env: { PATH: `${dir}:${process.env.PATH}`, TAG: 'v0.2.0', SHA: sha, NOTES: 'n', REMOTE: dir },
    encoding: 'utf8',
  });
  rmSync(dir, { recursive: true, force: true });
  return { status: run.status, out: run.stdout + run.stderr, sha };
}

test('chưa có tag, hoặc tag đúng commit, thì tạo release', () => {
  const fresh = publish({});
  assert.equal(fresh.status, 0, fresh.out);
  assert.match(fresh.out, new RegExp(`gh release create v0.2.0 --target ${fresh.sha}`));
  // Tag đã có thì không gửi `--target`, để bước khôi phục không bị đòi quyền Workflows.
  const tagged = publish({ tagAt: 'sha' });
  assert.equal(tagged.status, 0, tagged.out);
  assert.match(tagged.out, /gh release create v0.2.0 --verify-tag/);
  assert.doesNotMatch(tagged.out, /--target/);
});

test('tag trỏ commit khác thì không tạo release', () => {
  const run = publish({ tagAt: 'other' });
  assert.equal(run.status, 1);
  assert.doesNotMatch(run.out, /gh release create/);
});

test('tạo release hỏng thì in lệnh khôi phục', () => {
  const run = publish({ ghStatus: 1 });
  assert.equal(run.status, 1);
  assert.match(run.out, new RegExp(`git tag -a v0.2.0 ${run.sha}`));
});
