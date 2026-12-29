/**
 * CLI: npm run qa -- --brand shibori [--deep-alt]   (or --all)
 * Writes reports/<brand>-<YYYY-MM-DD>.md and .json plus reports/index.html (dashboard of this run).
 * Exit code 1 when any errors were found.
 */
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ALL_BRANDS, resolveBrand, type BrandConfig } from '@valam/config';
import {
  buildUserAgent,
  createPoliteFetcher,
  envNumber,
  envString,
  loadDotEnv,
  paint,
  repoRoot,
} from '@valam/core';
import { renderQaSummary } from './console';
import { writeDashboard } from './dashboard';
import { writeReport } from './report';
import { runQa } from './run';

async function main(): Promise<void> {
  loadDotEnv();
  const { values } = parseArgs({
    options: {
      brand: { type: 'string', short: 'b' },
      all: { type: 'boolean', default: false },
      'deep-alt': { type: 'boolean', default: false },
      out: { type: 'string', default: join(repoRoot(), 'reports') },
    },
  });
  if (!values.brand && !values.all) {
    console.error('Usage: npm run qa -- --brand <id> | --all [--deep-alt] [--out <dir>]');
    process.exit(2);
  }
  const brands: readonly BrandConfig[] = values.all
    ? ALL_BRANDS
    : [resolveBrand(values.brand ?? '')];
  const fetcher = createPoliteFetcher({
    userAgent: buildUserAgent(envString('TOOLKIT_CONTACT')),
    minIntervalMs: envNumber('REQUEST_INTERVAL_MS', 1000),
    timeoutMs: envNumber('REQUEST_TIMEOUT_MS', 15_000),
  });

  const outDir = values.out ?? 'reports';
  const reports = [];
  for (const brand of brands) {
    console.log(paint.cyan(`→ ${brand.brandName}`) + paint.grey(` (${brand.domains.join(', ')})`));
    const report = await runQa(brand, fetcher, { deepAlt: values['deep-alt'] });
    const files = await writeReport(report, outDir);
    console.log(paint.grey(`  ${files.markdown}`));
    reports.push(report);
  }
  const dashboard = await writeDashboard({ reports }, outDir);
  console.log(`\n${renderQaSummary(reports)}\n\nDashboard: ${paint.bold(dashboard)}`);
  const errors = reports.reduce((sum, r) => sum + r.summary.errors, 0);
  process.exitCode = errors > 0 ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
