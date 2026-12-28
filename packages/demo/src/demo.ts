/**
 * Runs the real toolkit code end to end against the demo stores and writes the results
 * to one folder: theme settings, QA reports, uptime JSON and the HTML dashboard.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ALL_BRANDS, BRANDS, type BrandConfig } from '@valam/config';
import { createPoliteFetcher, istDate, type Fetcher } from '@valam/core';
import { runQa, writeDashboard, writeReport, type QaReport } from '@valam/qa-checker';
import { generateThemeSettings, writeThemeSettings } from '@valam/theme-config';
import { checkAll, isHealthy, type UptimeResult } from '@valam/uptime-monitor';
import { DEMO_QA_BRANDS, createDemoFetcher } from './stores';

export interface DemoOptions {
  /** Folder for every output file. */
  outDir: string;
  /** Upper bound of the simulated per-request latency (0 = instant, for tests). */
  maxLatencyMs?: number;
  now?: Date;
}

export interface DemoResult {
  themeFiles: string[];
  reports: QaReport[];
  uptime: UptimeResult[];
  dashboard: string;
}

/** The polite fetcher (allowlist, robots.txt, rate limit) on top of the demo network. */
export function createDemoPoliteFetcher(maxLatencyMs = 0): Fetcher {
  return createPoliteFetcher({
    baseFetch: createDemoFetcher(maxLatencyMs),
    minIntervalMs: 0,
    maxRetries: 0,
  });
}

/** Announcement texts per Shopify brand: shows that no copy is shared between stores. */
export function announcementPreview(
  brands: readonly BrandConfig[],
): Array<{ brand: string; lines: string[] }> {
  return brands
    .filter((b) => b.platform === 'shopify')
    .map((brand) => {
      const bar = generateThemeSettings(brand).current.sections['valam-announcement-bar'];
      const lines = (bar?.block_order ?? []).map((id) =>
        String(bar?.blocks[id]?.settings.text ?? ''),
      );
      return { brand: brand.brandName, lines };
    });
}

export async function runDemo(options: DemoOptions): Promise<DemoResult> {
  const now = options.now ?? new Date();
  const fetcher = createDemoPoliteFetcher(options.maxLatencyMs ?? 0);
  await mkdir(options.outDir, { recursive: true });

  // 1. Theme settings for the three fashion stores with fixtures.
  const themeDir = join(options.outDir, 'theme');
  const themeFiles = [];
  for (const brand of [BRANDS.shibori, BRANDS.manpasand, BRANDS.westernvastr]) {
    themeFiles.push(await writeThemeSettings(brand, themeDir));
  }

  // 2. QA reports for every brand with catalogue fixtures.
  const reports: QaReport[] = [];
  for (const brand of DEMO_QA_BRANDS) {
    const report = await runQa(brand, fetcher, { now });
    await writeReport(report, options.outDir);
    reports.push(report);
  }

  // 3. Uptime across all ten domains (DNS is simulated as resolving). With a fixed `now`
  // (tests) response times are fixed too; otherwise they are the real simulated latency.
  const uptime = await checkAll(ALL_BRANDS, {
    fetcher,
    resolveDns: async () => undefined,
    ...(options.now ? { now: () => now.getTime() } : {}),
  });
  await writeFile(
    join(options.outDir, `uptime-${istDate(now)}.json`),
    `${JSON.stringify(uptime, null, 2)}\n`,
    'utf8',
  );

  // 4. One dashboard for everything.
  const dashboard = await writeDashboard(
    {
      reports,
      uptime: uptime.map((r) => ({ ...r, healthy: isHealthy(r) })),
      generatedAt: now,
      demo: true,
    },
    options.outDir,
  );

  return { themeFiles, reports, uptime, dashboard };
}
