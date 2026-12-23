/* Điều kiện phát hành production. Dùng: node scripts/release-check.mjs <thư mục của tag> */
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REQUIRED_CHECKS = [
  'Docs & Spec',
  'Secret Scan',
  'Quality',
  'Unit & Worker tests',
  'Bundle size',
  'E2E',
  'Deploy staging',
];

export function checkRelease({ tag, packageVersion, changelog, wranglerConfig }) {
  const version = /^v(\d+\.\d+\.\d+)$/.exec(tag)?.[1];
  if (!version) throw new Error(`Tag "${tag}" phải có dạng vX.Y.Z`);
  if (version !== packageVersion) {
    throw new Error(`Tag ${tag} không khớp package.json (${packageVersion})`);
  }
  const section = changelog.split(/^## /m).find((part) => part.startsWith(`[${version}]`));
  const notes = section?.split('\n').slice(1).join('\n').trim();
  if (!notes) throw new Error(`CHANGELOG.md chưa có mục [${version}]`);
  const database = wranglerConfig.d1_databases?.find((d) => d.binding === 'DB');
  if (!database?.database_id || /^[0-]+$/.test(database.database_id)) {
    throw new Error('D1 production chưa tạo: database_id trong wrangler.jsonc còn trống');
  }
  return { version, notes };
}

export function requireChecks(checkRuns) {
  const bad = REQUIRED_CHECKS.filter((name) => {
    const runs = checkRuns.filter((run) => run.name === name);
    // Chạy tay CI tạo thêm run `Deploy staging` bị skipped; chỉ tính là lỗi nếu không có run xanh.
    const real = runs.filter((run) => run.conclusion !== 'skipped');
    return real.length === 0 || real.some((run) => run.conclusion !== 'success');
  });
  if (bad.length > 0) throw new Error(`Commit này chưa xanh CI: ${bad.join(', ')}`);
}

/* Phát hành lại bản cũ sẽ đè bản mới. Muốn lùi thì dùng `wrangler rollback` (SPEC-OPS-01 §5). */
export function requireNewer(version, releases) {
  const latest = releases
    .filter((r) => !r.draft && /^v\d+\.\d+\.\d+$/.test(r.tag_name))
    .map((r) => r.tag_name.slice(1))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .at(-1);
  if (latest && version.localeCompare(latest, 'en', { numeric: true }) <= 0) {
    throw new Error(`Bản đã phát hành v${latest} mới hơn hoặc trùng v${version}`);
  }
}

/* Bản đang chạy có thể chưa có GitHub Release (job hỏng sau deploy), nên so thêm với /api/health. */
export function requireNotOlderThanLive(version, sha, live) {
  const [current, liveSha = ''] = String(live).split('+');
  if (!/^\d+\.\d+\.\d+$/.test(current)) throw new Error(`Bản đang chạy không đọc được: "${live}"`);
  const order = version.localeCompare(current, 'en', { numeric: true });
  if (order < 0 || (order === 0 && !(liveSha && sha.startsWith(liveSha)))) {
    throw new Error(`Production đang chạy ${live}, mới hơn hoặc khác với v${version}`);
  }
}

export function requireReviewers(environment) {
  const rule = environment.protection_rules?.find((r) => r.type === 'required_reviewers');
  if (!rule?.reviewers?.length) {
    throw new Error('Environment production chưa có người duyệt');
  }
}

async function main(releaseDir) {
  const { TAG, SHA, GITHUB_REPOSITORY: repo, GITHUB_TOKEN, GITHUB_OUTPUT } = process.env;
  const { PRODUCTION_URL } = process.env;
  const api = async (path) => {
    const response = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${GITHUB_TOKEN}`,
      },
    });
    if (!response.ok) throw new Error(`GitHub API ${path}: HTTP ${response.status}`);
    return response.json();
  };
  const read = (file) => readFileSync(join(releaseDir, file), 'utf8');
  const { unstable_readConfig } = await import('wrangler');

  const { version, notes } = checkRelease({
    tag: TAG,
    packageVersion: JSON.parse(read('package.json')).version,
    changelog: read('CHANGELOG.md'),
    wranglerConfig: unstable_readConfig({ config: join(releaseDir, 'wrangler.jsonc') }),
  });
  requireChecks((await api(`commits/${SHA}/check-runs?per_page=100`)).check_runs);
  requireReviewers(await api('environments/production'));
  requireNewer(version, await api('releases?per_page=100'));
  if (PRODUCTION_URL) {
    const health = await fetch(new URL('/api/health', PRODUCTION_URL), {
      signal: AbortSignal.timeout(10_000),
    });
    if (!health.ok) throw new Error(`Không đọc được bản đang chạy: HTTP ${health.status}`);
    requireNotOlderThanLive(version, SHA, (await health.json()).version);
  } else {
    console.log('::warning::Chưa đặt biến PRODUCTION_URL, không so được với bản đang chạy');
  }

  appendFileSync(GITHUB_OUTPUT, `notes<<RELEASE_NOTES_${SHA}\n${notes}\nRELEASE_NOTES_${SHA}\n`);
  console.log(`[release-check] OK: ${TAG} (${SHA})`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv[2]);
