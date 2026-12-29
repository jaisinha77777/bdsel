import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_BRANDS } from '@valam/config';
import { announcementPreview, latencyFor, runDemo } from '../src/index';

const NOW = new Date('2026-12-28T04:00:00Z');

describe('runDemo', () => {
  it('runs every step offline and finds each planted problem', async () => {
    const outDir = await mkdtemp(join(tmpdir(), 'demo-'));
    const result = await runDemo({ outDir, now: NOW });

    expect(result.themeFiles).toHaveLength(3);
    const byBrand = Object.fromEntries(
      result.reports.map((r) => [
        r.brand,
        r.domains.flatMap((d) => d.findings.map((f) => f.check)),
      ]),
    );
    expect(byBrand.shibori).toEqual(
      expect.arrayContaining(['sold-out', 'no-images', 'missing-alt', 'broken-link']),
    );
    expect(byBrand.manpasand).toEqual(
      expect.arrayContaining(['banned-string', 'meta-description']),
    );
    expect(byBrand.westernvastr).toEqual(
      expect.arrayContaining(['permanent-discount', 'free-shipping-conflict']),
    );
    expect(byBrand.westernvastr).not.toContain('broken-link');
    expect(byBrand.cafora).toEqual(['placeholder', 'free-shipping-conflict']);

    const down = result.uptime.filter((r) => r.status !== 'up').map((r) => [r.domain, r.status]);
    expect(result.uptime).toHaveLength(10);
    expect(down).toEqual([
      ['joyfeel.in', 'store_unavailable'],
      ['uk.crzycozy.com', 'http_error'],
    ]);

    const files = (await readdir(outDir)).sort();
    expect(files).toEqual(
      expect.arrayContaining([
        'index.html',
        'shibori-2026-12-28.md',
        'cafora-2026-12-28.json',
        'uptime-2026-12-28.json',
        'theme',
      ]),
    );
    const html = await readFile(result.dashboard, 'utf8');
    expect(html).toContain('Demo run on sample store data');
    expect(html).toContain('Western Vastr');
  });

  it('is repeatable: two runs give the same findings', async () => {
    const [a, b] = await Promise.all([
      runDemo({ outDir: await mkdtemp(join(tmpdir(), 'demo-')), now: NOW }),
      runDemo({ outDir: await mkdtemp(join(tmpdir(), 'demo-')), now: NOW }),
    ]);
    expect(a.reports).toEqual(b.reports);
  });
});

describe('demo helpers', () => {
  it('previews per-brand announcement copy without sharing text', () => {
    const preview = announcementPreview(ALL_BRANDS);
    expect(preview).toHaveLength(6);
    expect(preview[0]?.lines[0]).toBe('Free shipping on orders above ₹999');
    expect(preview[1]?.lines.join(' ')).not.toContain('SHIBORI');
  });

  it('gives a stable latency per URL', () => {
    expect(latencyFor('https://shibori.in/', 180)).toBe(latencyFor('https://shibori.in/', 180));
    expect(latencyFor('https://shibori.in/', 0)).toBe(0);
    expect(latencyFor('https://shibori.in/', 180)).toBeLessThan(180);
  });
});
