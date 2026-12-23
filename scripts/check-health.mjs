/* Chờ /api/health trả đúng phiên bản vừa deploy. Dùng: node scripts/check-health.mjs <url> <version> */
import { fileURLToPath } from 'node:url';

export async function checkHealth(
  baseUrl,
  expected,
  { fetch = globalThis.fetch, attempts = 20, delayMs = 3000 } = {},
) {
  let last = 'chưa gọi được';
  for (let i = 1; i <= attempts; i += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`, {
        signal: AbortSignal.timeout(10_000),
      });
      const body = await response.json();
      if (response.ok && body.version === expected && body.db === 'ok') return;
      last = `HTTP ${response.status} ${JSON.stringify(body)}`;
    } catch (error) {
      last = error.message;
    }
    if (i < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw new Error(`/api/health không trả phiên bản ${expected}: ${last}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [url, expected] = process.argv.slice(2);
  await checkHealth(url, expected);
  console.log(`[check-health] OK: ${url} đang chạy ${expected}`);
}
