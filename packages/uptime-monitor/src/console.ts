/**
 * Coloured terminal table of uptime results (the webhook keeps the plain-text summary).
 */
import { paint, renderTable, type Painter } from '@valam/core';
import type { UptimeResult } from './check';
import { isHealthy, statusText } from './summary';

/** Problems first, then healthy domains, with a headline count. */
export function renderUptimeTable(results: UptimeResult[], painter: Painter = paint): string {
  const sorted = [...results].sort((a, b) => Number(isHealthy(a)) - Number(isHealthy(b)));
  const rows = sorted.map((r) => {
    const ok = isHealthy(r);
    return [
      r.domain,
      r.brandName,
      ok ? painter.green('● up') : painter.red(`● ${statusText(r.status)}`),
      ok ? `${r.responseMs} ms` : painter.grey('—'),
      ok ? '' : r.detail,
    ];
  });
  const up = results.filter(isHealthy).length;
  const headline =
    up === results.length
      ? painter.green(`All ${results.length} domains up`)
      : painter.red(`${results.length - up} of ${results.length} domains need attention`);
  return `${renderTable(['Domain', 'Brand', 'Status', 'Time', 'Detail'], rows, { alignRight: [3], painter })}\n\n${headline}`;
}
