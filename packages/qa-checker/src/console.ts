/**
 * Coloured terminal summary of a QA run: one row per brand plus a totals line.
 */
import { paint, renderTable, type Painter } from '@valam/core';
import { brandHealth, topFindings } from './dashboard';
import type { QaReport } from './types';

/** One table row per brand, worst first, followed by a totals line. */
export function renderQaSummary(reports: QaReport[], painter: Painter = paint): string {
  const sorted = [...reports].sort(
    (a, b) => b.summary.errors - a.summary.errors || b.summary.warnings - a.summary.warnings,
  );
  const rows = sorted.map((r) => {
    const health = brandHealth(r);
    const icon =
      health === 'critical'
        ? painter.red('●')
        : health === 'attention'
          ? painter.yellow('●')
          : painter.green('●');
    const top = topFindings(r, 1)[0];
    return [
      `${icon} ${r.brandName}`,
      r.summary.errors > 0 ? painter.red(String(r.summary.errors)) : painter.grey('0'),
      r.summary.warnings > 0 ? painter.yellow(String(r.summary.warnings)) : painter.grey('0'),
      top ? top.message : painter.green('all clear'),
    ];
  });
  const errors = reports.reduce((s, r) => s + r.summary.errors, 0);
  const warnings = reports.reduce((s, r) => s + r.summary.warnings, 0);
  const totals = `${painter.bold(String(reports.length))} brands · ${painter.red(`${errors} errors`)} · ${painter.yellow(`${warnings} warnings`)}`;
  return `${renderTable(['Brand', 'Errors', 'Warnings', 'Top issue'], rows, { alignRight: [1, 2], painter })}\n\n${totals}`;
}
