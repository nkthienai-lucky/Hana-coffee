import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      {
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: {
              bindings: {
                ENVIRONMENT: 'local',
                SESSION_SECRET: 'test-session-secret',
                PIN_PEPPER: 'test-pin-pepper',
                COUNTER_DEV_TOKEN: 'test-counter-token',
                ZALO_WEBHOOK_SECRET: 'test-zalo-secret',
                GOOGLE_CLIENT_ID: 'test-client',
                GOOGLE_CLIENT_SECRET: 'test-secret',
                OWNER_EMAILS: 'chu@example.com',
                TEST_MIGRATIONS: await readD1Migrations('./migrations'),
                TEST_SEED: readFileSync('./seed/dev.sql', 'utf8'),
              },
            },
          })),
        ],
        test: { name: 'worker', include: ['tests/worker/**/*.test.ts'] },
      },
    ],
  },
});
