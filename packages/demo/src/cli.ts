/**
 * Offline demo: npm run demo [-- --open] [--serve] [--fast]
 *
 * Runs the real theme, QA and uptime code against the sample stores in fixtures/ and
 * writes everything to reports/demo/. Output is identical on every run and needs no
 * network, so it is safe to present live.
 *   --open   open the HTML dashboard in the default browser
 *   --serve  then start the product API on the sample data (PORT, default 3000)
 *   --fast   skip the simulated network latency
 */
import { spawn } from 'node:child_process';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { ALL_BRANDS } from '@valam/config';
import { envNumber, paint, repoRoot } from '@valam/core';
import { createApp } from '@valam/product-endpoints';
import { renderQaSummary } from '@valam/qa-checker';
import { renderUptimeTable } from '@valam/uptime-monitor';
import { announcementPreview, createDemoPoliteFetcher, runDemo } from './index';

/** Prints a numbered section heading. */
function step(n: number, title: string): void {
  console.log(`\n${paint.bold(paint.cyan(`${n}.`))} ${paint.bold(title)}\n`);
}

/** Opens a file with the OS default application, without waiting for it. */
function openFile(file: string): void {
  const [command, args] =
    process.platform === 'darwin'
      ? ['open', [file]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', file]]
        : ['xdg-open', [file]];
  const child = spawn(command, args, { detached: true, stdio: 'ignore' });
  child.on('error', () =>
    console.log(paint.yellow(`Could not open a browser; open ${file} yourself.`)),
  );
  child.unref();
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      open: { type: 'boolean', default: false },
      serve: { type: 'boolean', default: false },
      fast: { type: 'boolean', default: false },
      out: { type: 'string', default: join(repoRoot(), 'reports', 'demo') },
    },
  });
  const root = repoRoot();
  const outDir = values.out ?? join(root, 'reports', 'demo');
  const show = (file: string) => relative(root, file) || file;

  console.log(paint.bold('valam-store-toolkit demo'));
  console.log(
    paint.grey(
      'Sample store data from fixtures/. No network is used; results are the same every run.',
    ),
  );

  const result = await runDemo({ outDir, maxLatencyMs: values.fast ? 0 : 180 });

  step(1, 'Theme settings: each store gets its own copy from config/brands.ts');
  for (const { brand, lines } of announcementPreview(ALL_BRANDS).slice(0, 3)) {
    console.log(`  ${paint.bold(brand)}`);
    for (const line of lines) console.log(`    ${paint.grey('│')} ${line}`);
  }
  console.log(paint.grey(`\n  Written: ${result.themeFiles.map(show).join(', ')}`));

  step(2, 'Store QA: catalogue, SEO basics, banned strings, placeholders, menu links');
  console.log(renderQaSummary(result.reports));

  step(3, 'Uptime: all 10 domains');
  console.log(renderUptimeTable(result.uptime));

  step(4, 'Dashboard');
  console.log(`  ${paint.bold(show(result.dashboard))}`);
  console.log(paint.grey(`  Markdown and JSON reports are in ${show(outDir)}/`));
  if (values.open) openFile(result.dashboard);

  if (values.serve) {
    const port = envNumber('PORT', 3000);
    const app = createApp({ fetcher: createDemoPoliteFetcher(values.fast ? 0 : 180) });
    const server = app.listen(port, () => {
      step(5, `Product API on sample data: http://localhost:${port}`);
      for (const path of [
        '/brands',
        '/shibori/products?inStock=true',
        '/manpasand/products?collection=sarees',
        '/westernvastr/products/linen-co-ord-set-sage',
        '/shibori/collections',
      ]) {
        console.log(`  curl -i "http://localhost:${port}${path}"`);
      }
      console.log(
        paint.grey('\n  Run a request twice to see X-Cache go from MISS to HIT. Ctrl+C to stop.'),
      );
    });
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.on(signal, () => server.close(() => process.exit(0)));
    }
  }
}

main().catch((error: unknown) => {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
