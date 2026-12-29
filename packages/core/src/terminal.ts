/**
 * Minimal terminal styling: ANSI colours and an aligned table renderer.
 * Colour is used only on a TTY and is disabled by NO_COLOR (https://no-color.org);
 * FORCE_COLOR=1 turns it on (e.g. for CI logs that render ANSI).
 */

/** Decides once whether stdout should get colour codes. */
export function colourEnabled(
  env: NodeJS.ProcessEnv = process.env,
  isTTY = Boolean(process.stdout.isTTY),
): boolean {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false;
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== '0') return true;
  return isTTY;
}

const CODES = {
  bold: [1, 22],
  dim: [2, 22],
  red: [31, 39],
  green: [32, 39],
  yellow: [33, 39],
  blue: [34, 39],
  cyan: [36, 39],
  grey: [90, 39],
} as const;

export type Style = keyof typeof CODES;
export type Painter = Record<Style, (text: string) => string>;

/** Builds styling functions; with colour off they return the text unchanged. */
export function createPainter(enabled = colourEnabled()): Painter {
  const entries = Object.entries(CODES).map(([name, [open, close]]) => [
    name,
    (text: string) => (enabled ? `\u001b[${open}m${text}\u001b[${close}m` : text),
  ]);
  return Object.fromEntries(entries) as Painter;
}

/** Shared painter for CLIs. */
export const paint: Painter = createPainter();

/** Removes ANSI escape codes (used to measure visible width). */
export function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001b\[[0-9;]*m/g, '');
}

/** Visible width of a string, counting emoji/wide symbols as two columns. */
export function visibleWidth(text: string): number {
  let width = 0;
  for (const char of stripAnsi(text)) {
    const code = char.codePointAt(0) ?? 0;
    // Variation selectors and zero-width joiners take no space.
    if (code === 0xfe0f || code === 0x200d) continue;
    width += code >= 0x1f300 || (code >= 0x2600 && code <= 0x27bf) ? 2 : 1;
  }
  return width;
}

/** Pads a (possibly coloured) cell to `width` visible columns. */
function pad(text: string, width: number, align: 'left' | 'right'): string {
  const fill = ' '.repeat(Math.max(0, width - visibleWidth(text)));
  return align === 'right' ? fill + text : text + fill;
}

export interface TableOptions {
  /** Column indexes to right-align (numbers). */
  alignRight?: number[];
  painter?: Painter;
}

/** Renders rows as an aligned table with a bold header and a rule under it. */
export function renderTable(
  header: string[],
  rows: string[][],
  options: TableOptions = {},
): string {
  const p = options.painter ?? paint;
  const right = new Set(options.alignRight ?? []);
  const widths = header.map((h, i) =>
    Math.max(visibleWidth(h), ...rows.map((row) => visibleWidth(row[i] ?? ''))),
  );
  const line = (cells: string[]) =>
    cells
      .map((cell, i) => pad(cell, widths[i] ?? 0, right.has(i) ? 'right' : 'left'))
      .join('  ')
      .trimEnd();
  return [
    p.bold(line(header)),
    p.grey(widths.map((w) => '─'.repeat(w)).join('  ')),
    ...rows.map(line),
  ].join('\n');
}
