import { describe, expect, it } from 'vitest';
import { createPainter } from '@valam/core';
import type { UptimeResult } from '../src/check';
import { renderUptimeTable } from '../src/console';

const row = (domain: string, status: UptimeResult['status'], detail: string): UptimeResult => ({
  brand: 'x',
  brandName: 'Brand',
  domain,
  status,
  httpStatus: status === 'up' ? 200 : 503,
  responseMs: 88,
  detail,
  checkedAt: '2026-12-28T03:15:00.000Z',
});

describe('renderUptimeTable', () => {
  it('lists problems first and summarises', () => {
    const text = renderUptimeTable(
      [row('shibori.in', 'up', 'HTTP 200'), row('uk.crzycozy.com', 'http_error', 'HTTP 503')],
      createPainter(false),
    );
    const lines = text.split('\n');
    expect(lines[2]).toMatch(/^uk\.crzycozy\.com\s+Brand\s+● HTTP error\s+—\s+HTTP 503$/);
    expect(lines[3]).toMatch(/^shibori\.in\s+Brand\s+● up\s+88 ms$/);
    expect(lines.at(-1)).toBe('1 of 2 domains need attention');
  });

  it('celebrates when everything is up', () => {
    expect(renderUptimeTable([row('cafora.in', 'up', 'ok')], createPainter(false))).toMatch(
      /All 1 domains up$/,
    );
  });
});
