import { describe, expect, it } from 'vitest';
import { BRANDS } from '@valam/config';
import { createPoliteFetcher, createPainter, stripAnsi } from '@valam/core';
import { createFixtureFetcher, readFixture, shopifyFixtureRoutes } from '@valam/core/testing';
import { renderQaSummary } from '../src/console';
import { brandHealth, renderDashboard, topFindings } from '../src/dashboard';
import { runQa } from '../src/run';
import type { QaReport } from '../src/types';

const NOW = new Date('2026-12-28T04:00:00Z');

async function reports(): Promise<QaReport[]> {
  const fetcher = createPoliteFetcher({
    baseFetch: createFixtureFetcher({
      ...shopifyFixtureRoutes('manpasandfashion.in', 'manpasand'),
      'https://cafora.in/': { body: readFixture('cafora', 'homepage.html') },
    }),
    minIntervalMs: 0,
  });
  return [
    await runQa(BRANDS.manpasand, fetcher, { now: NOW }),
    await runQa(BRANDS.cafora, fetcher, { now: NOW }),
  ];
}

const healthy: QaReport = {
  brand: 'joyfeel',
  brandName: 'JoyFeel',
  platform: 'shopify',
  generatedAt: NOW.toISOString(),
  date: '2026-12-28',
  domains: [
    {
      domain: 'joyfeel.in',
      catalog: null,
      homepage: {
        fetched: true,
        title: null,
        metaDescription: null,
        bannedStringsFound: [],
        placeholders: [],
        freeShippingAmountsINR: [],
        navLinks: [],
      },
      findings: [],
    },
  ],
  summary: { errors: 0, warnings: 0 },
};

describe('dashboard', () => {
  it('rates brand health and ranks the most striking findings first', async () => {
    const [manpasand] = await reports();
    expect(brandHealth(manpasand!)).toBe('critical');
    expect(brandHealth(healthy)).toBe('healthy');
    expect(topFindings(manpasand!)[0]?.check).toBe('banned-string');
    expect(topFindings(manpasand!).every((f) => f.severity !== 'info')).toBe(true);
  });

  it('renders cards, KPIs, uptime and escapes content', async () => {
    const all = await reports();
    const html = renderDashboard({
      reports: [healthy, ...all],
      uptime: [
        {
          domain: 'joyfeel.in',
          brandName: 'JoyFeel',
          status: 'store_unavailable',
          healthy: false,
          httpStatus: 402,
          responseMs: 40,
          detail: '<b>closed</b>',
        },
        {
          domain: 'shibori.in',
          brandName: 'Shibori Indian',
          status: 'up',
          healthy: true,
          httpStatus: 200,
          responseMs: 90,
          detail: 'HTTP 200',
        },
      ],
      generatedAt: NOW,
      demo: true,
    });
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('<title>Store Health Dashboard</title>');
    expect(html).toContain('Demo run on sample store data');
    expect(html).toContain('<code>Shibori Indian</code>');
    expect(html).toContain('<code>{PRODUCT}</code>');
    expect(html).toContain('1/2 domains up');
    expect(html).toContain('&lt;b&gt;closed&lt;/b&gt;');
    expect(html).not.toContain('<b>closed</b>');
    expect(html).toContain('href="manpasand-2026-12-28.md"');
    // Worst brand first, healthy brand last.
    expect(html.indexOf('Manpasand Fashion')).toBeLessThan(html.indexOf('>JoyFeel<'));
  });
});

describe('renderQaSummary', () => {
  it('prints one row per brand, worst first, with totals', async () => {
    const text = stripAnsi(renderQaSummary([healthy, ...(await reports())], createPainter(false)));
    const lines = text.split('\n');
    expect(lines[0]).toMatch(/^Brand\s+Errors\s+Warnings\s+Top issue$/);
    expect(lines[2]).toMatch(
      /^● Manpasand Fashion\s+\d+\s+\d+\s+Another brand’s name appears on this site$/,
    );
    expect(lines[4]).toMatch(/^● JoyFeel\s+0\s+0\s+all clear$/);
    expect(lines.at(-1)).toMatch(/^3 brands · \d+ errors · \d+ warnings$/);
  });
});

describe('statusLabel', () => {
  it('formats uptime statuses for people', async () => {
    const { statusLabel } = await import('../src/dashboard');
    expect(statusLabel('http_error')).toBe('HTTP error');
    expect(statusLabel('dns_failure')).toBe('DNS failure');
    expect(statusLabel('store_unavailable')).toBe('Store unavailable');
    expect(statusLabel('up')).toBe('Up');
  });
});
