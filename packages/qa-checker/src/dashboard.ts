/**
 * Renders every brand's QA report (and, optionally, the uptime results) as one
 * self-contained HTML page — reports/index.html — that reads well on a projector.
 * No external assets: styles are inline, so the file opens anywhere, offline.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { escapeHtml } from '@valam/core';
import type { Finding, QaReport } from './types';

/** One uptime row, decoupled from the uptime-monitor package's own type. */
export interface DashboardUptimeRow {
  domain: string;
  brandName: string;
  status: string;
  healthy: boolean;
  httpStatus: number | null;
  responseMs: number;
  detail: string;
}

export interface DashboardInput {
  reports: QaReport[];
  uptime?: DashboardUptimeRow[];
  generatedAt?: Date;
  /** Shows a "sample data" banner when the page was built from fixtures. */
  demo?: boolean;
}

/** Overall health of a brand: any error is critical, any warning needs attention. */
export type Health = 'critical' | 'attention' | 'healthy';

export function brandHealth(report: QaReport): Health {
  if (report.summary.errors > 0) return 'critical';
  if (report.summary.warnings > 0) return 'attention';
  return 'healthy';
}

const HEALTH_LABEL: Record<Health, string> = {
  critical: 'Needs fixing',
  attention: 'Check soon',
  healthy: 'Healthy',
};

const PLATFORM_LABEL: Record<QaReport['platform'], string> = {
  shopify: 'Shopify',
  woocommerce: 'WooCommerce',
  amazon: 'Amazon',
};

/** "http_error" -> "HTTP error", "dns_failure" -> "DNS failure", "up" -> "Up". */
export function statusLabel(status: string): string {
  const words = status.split('_');
  const first = words[0] ?? '';
  const head = ['http', 'dns'].includes(first)
    ? first.toUpperCase()
    : first.charAt(0).toUpperCase() + first.slice(1);
  return [head, ...words.slice(1)].join(' ');
}

const SEVERITY_ORDER: Record<Finding['severity'], number> = { error: 0, warning: 1, info: 2 };

/** Within a severity, the checks a shopper or client would notice first are listed first. */
const CHECK_PRIORITY = [
  'homepage-unreachable',
  'catalog-unreachable',
  'banned-string',
  'placeholder',
  'free-shipping-conflict',
  'broken-link',
  'no-images',
  'meta-description',
  'permanent-discount',
  'sold-out',
];
const priority = (check: string) => {
  const index = CHECK_PRIORITY.indexOf(check);
  return index === -1 ? CHECK_PRIORITY.length : index;
};

/** Findings worth showing on a card: errors first, then warnings; info notes are left out. */
export function topFindings(report: QaReport, limit = 6): Array<Finding & { domain: string }> {
  return report.domains
    .flatMap((d) => d.findings.map((f) => ({ ...f, domain: d.domain })))
    .filter((f) => f.severity !== 'info')
    .sort(
      (a, b) =>
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
        priority(a.check) - priority(b.check),
    )
    .slice(0, limit);
}

const e = escapeHtml;

function renderFinding(f: Finding & { domain: string }, multiDomain: boolean): string {
  const items =
    f.items && f.items.length > 0
      ? `<div class="items">${f.items
          .slice(0, 4)
          .map((i) => `<code>${e(i)}</code>`)
          .join(
            ' ',
          )}${f.items.length > 4 ? ` <span class="more">+${f.items.length - 4} more</span>` : ''}</div>`
      : '';
  const where = multiDomain ? `<span class="where">${e(f.domain)}</span> ` : '';
  return `<li class="finding ${f.severity}"><span class="dot" aria-hidden="true"></span><div>${where}${e(f.message)}${items}</div></li>`;
}

function renderCard(report: QaReport): string {
  const health = brandHealth(report);
  const findings = topFindings(report);
  const multiDomain = report.domains.length > 1;
  const catalogs = report.domains.map((d) => d.catalog).filter((c) => c !== null);
  const products = catalogs.reduce((sum, c) => sum + c.productCount, 0);
  const soldOut = catalogs.reduce((sum, c) => sum + c.soldOut.length, 0);
  const stats =
    catalogs.length > 0
      ? `<dl class="stats">
          <div><dt>Products</dt><dd>${products}</dd></div>
          <div><dt>Sold out</dt><dd>${soldOut}</dd></div>
          <div><dt>Errors</dt><dd class="n-error">${report.summary.errors}</dd></div>
          <div><dt>Warnings</dt><dd class="n-warning">${report.summary.warnings}</dd></div>
        </dl>`
      : `<dl class="stats">
          <div><dt>Errors</dt><dd class="n-error">${report.summary.errors}</dd></div>
          <div><dt>Warnings</dt><dd class="n-warning">${report.summary.warnings}</dd></div>
        </dl>`;
  return `<article class="card ${health}">
      <header>
        <div>
          <h2>${e(report.brandName)}</h2>
          <p class="meta">${PLATFORM_LABEL[report.platform]} · ${report.domains.map((d) => e(d.domain)).join(', ')}</p>
        </div>
        <span class="pill">${HEALTH_LABEL[health]}</span>
      </header>
      ${stats}
      ${
        findings.length > 0
          ? `<ul class="findings">${findings.map((f) => renderFinding(f, multiDomain)).join('')}</ul>`
          : '<p class="clean">No problems found.</p>'
      }
      <p class="report-link"><a href="${e(`${report.brand}-${report.date}.md`)}">Full report →</a></p>
    </article>`;
}

function renderUptime(rows: DashboardUptimeRow[]): string {
  const up = rows.filter((r) => r.healthy).length;
  const sorted = [...rows].sort((a, b) => Number(a.healthy) - Number(b.healthy));
  return `<section class="uptime">
      <h2>Uptime <span class="sub">${up}/${rows.length} domains up</span></h2>
      <div class="table-wrap"><table>
        <thead><tr><th>Domain</th><th>Brand</th><th>Status</th><th class="num">Time</th><th>Detail</th></tr></thead>
        <tbody>${sorted
          .map(
            (r) => `<tr class="${r.healthy ? 'ok' : 'down'}">
              <td><code>${e(r.domain)}</code></td>
              <td>${e(r.brandName)}</td>
              <td><span class="status">${e(statusLabel(r.status))}</span></td>
              <td class="num">${r.healthy ? `${r.responseMs} ms` : '—'}</td>
              <td>${e(r.detail)}</td>
            </tr>`,
          )
          .join('')}</tbody>
      </table></div>
    </section>`;
}

const STYLES = `
:root {
  --bg: #f6f7f9; --surface: #ffffff; --text: #16181d; --muted: #5d6470; --border: #e2e5ea;
  --red: #c62828; --red-bg: #fdecec; --amber: #a15c00; --amber-bg: #fff3dc;
  --green: #1d7a3a; --green-bg: #e5f5ea; --accent: #3b4fd8;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111318; --surface: #1a1d24; --text: #eceef2; --muted: #9aa2b1; --border: #2c313b;
    --red: #ff7a7a; --red-bg: #3a1c1f; --amber: #ffbe5c; --amber-bg: #3a2c14;
    --green: #6fd48f; --green-bg: #163222; --accent: #8c9bff;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text);
  font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
main { max-width: 1200px; margin: 0 auto; padding: 32px 16px 64px; }
h1 { font-size: 28px; margin: 0 0 4px; letter-spacing: -0.01em; }
.lede { color: var(--muted); margin: 0 0 24px; }
.banner { background: var(--amber-bg); color: var(--amber); border-radius: 8px; padding: 10px 14px; margin-bottom: 24px; font-weight: 500; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 32px; }
.kpi { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
.kpi .label { color: var(--muted); font-size: 14px; }
.kpi .value { font-size: 32px; font-weight: 700; font-variant-numeric: tabular-nums; }
.kpi.error .value { color: var(--red); } .kpi.warning .value { color: var(--amber); } .kpi.good .value { color: var(--green); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; }
.card { background: var(--surface); border: 1px solid var(--border); border-top: 4px solid var(--green);
  border-radius: 12px; padding: 18px; display: flex; flex-direction: column; min-width: 0; }
.card.critical { border-top-color: var(--red); } .card.attention { border-top-color: var(--amber); }
.card header { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
.card h2 { font-size: 20px; margin: 0; }
.meta { color: var(--muted); font-size: 14px; margin: 2px 0 0; overflow-wrap: anywhere; }
.pill { font-size: 13px; font-weight: 600; padding: 3px 10px; border-radius: 999px; white-space: nowrap;
  background: var(--green-bg); color: var(--green); }
.critical .pill { background: var(--red-bg); color: var(--red); }
.attention .pill { background: var(--amber-bg); color: var(--amber); }
.stats { display: flex; gap: 20px; margin: 14px 0; flex-wrap: wrap; }
.stats div { min-width: 56px; } .stats dt { color: var(--muted); font-size: 13px; }
.stats dd { margin: 0; font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
.n-error { color: var(--red); } .n-warning { color: var(--amber); }
.findings { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; flex: 1; align-content: start; }
.finding { display: flex; gap: 10px; font-size: 15px; }
.dot { flex: none; width: 10px; height: 10px; border-radius: 50%; margin-top: 7px; background: var(--amber); }
.finding.error .dot { background: var(--red); }
.where { color: var(--muted); font-size: 13px; }
.items { margin-top: 4px; display: flex; flex-wrap: wrap; gap: 4px; }
code { font: 13px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; background: var(--bg);
  border: 1px solid var(--border); border-radius: 4px; padding: 1px 5px; overflow-wrap: anywhere; }
.more { color: var(--muted); font-size: 13px; }
.clean { color: var(--green); flex: 1; }
.report-link { margin: 14px 0 0; font-size: 14px; } a { color: var(--accent); }
.uptime { margin-top: 40px; }
.uptime h2 { font-size: 22px; } .sub { color: var(--muted); font-weight: 400; font-size: 16px; margin-left: 8px; }
.table-wrap { overflow-x: auto; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; }
table { border-collapse: collapse; width: 100%; font-size: 15px; }
th, td { text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--border); vertical-align: top; }
th { color: var(--muted); font-weight: 600; font-size: 13px; } tr:last-child td { border-bottom: none; }
.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.status { font-weight: 600; white-space: nowrap; }
tr.ok .status { color: var(--green); } tr.down .status { color: var(--red); }
footer { color: var(--muted); font-size: 13px; margin-top: 40px; }
`;

/** Builds the dashboard HTML. Brands with the most errors come first. */
export function renderDashboard(input: DashboardInput): string {
  const generatedAt = input.generatedAt ?? new Date();
  const reports = [...input.reports].sort(
    (a, b) => b.summary.errors - a.summary.errors || b.summary.warnings - a.summary.warnings,
  );
  const errors = reports.reduce((s, r) => s + r.summary.errors, 0);
  const warnings = reports.reduce((s, r) => s + r.summary.warnings, 0);
  const healthy = reports.filter((r) => brandHealth(r) === 'healthy').length;
  const stamp = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(generatedAt);

  const kpis = [
    { label: 'Brands checked', value: String(reports.length), tone: '' },
    { label: 'Errors', value: String(errors), tone: errors > 0 ? 'error' : 'good' },
    { label: 'Warnings', value: String(warnings), tone: warnings > 0 ? 'warning' : 'good' },
    {
      label: 'Healthy brands',
      value: `${healthy}/${reports.length}`,
      tone: healthy === reports.length ? 'good' : '',
    },
  ];
  if (input.uptime) {
    const up = input.uptime.filter((r) => r.healthy).length;
    kpis.push({
      label: 'Domains up',
      value: `${up}/${input.uptime.length}`,
      tone: up === input.uptime.length ? 'good' : 'error',
    });
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Store Health Dashboard</title>
<style>${STYLES}</style>
</head>
<body>
<main>
  <h1>Store health</h1>
  <p class="lede">Valam store toolkit · generated ${e(stamp)} IST</p>
  ${input.demo ? '<div class="banner">Demo run on sample store data. The problems shown were planted on purpose.</div>' : ''}
  <section class="kpis">${kpis
    .map(
      (k) =>
        `<div class="kpi ${k.tone}"><div class="label">${e(k.label)}</div><div class="value">${e(k.value)}</div></div>`,
    )
    .join('')}</section>
  <section class="grid">${reports.map(renderCard).join('')}</section>
  ${input.uptime ? renderUptime(input.uptime) : ''}
  <footer>Generated by valam-store-toolkit. Full Markdown and JSON reports sit next to this file.</footer>
</main>
</body>
</html>
`;
}

/** Writes `<dir>/index.html` and returns its path. */
export async function writeDashboard(input: DashboardInput, dir: string): Promise<string> {
  await mkdir(dir, { recursive: true });
  const file = join(dir, 'index.html');
  await writeFile(file, renderDashboard(input), 'utf8');
  return file;
}
