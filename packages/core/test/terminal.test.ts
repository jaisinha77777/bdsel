import { describe, expect, it } from 'vitest';
import {
  colourEnabled,
  createPainter,
  renderTable,
  stripAnsi,
  visibleWidth,
} from '../src/terminal';

describe('terminal helpers', () => {
  it('respects NO_COLOR, FORCE_COLOR and TTY detection', () => {
    expect(colourEnabled({ NO_COLOR: '1' }, true)).toBe(false);
    expect(colourEnabled({ FORCE_COLOR: '1' }, false)).toBe(true);
    expect(colourEnabled({}, true)).toBe(true);
    expect(colourEnabled({}, false)).toBe(false);
  });

  it('paints only when enabled', () => {
    expect(createPainter(true).red('x')).toBe('\u001b[31mx\u001b[39m');
    expect(createPainter(false).red('x')).toBe('x');
  });

  it('measures visible width ignoring ANSI and counting emoji as two columns', () => {
    const p = createPainter(true);
    expect(stripAnsi(p.bold(p.green('ok')))).toBe('ok');
    expect(visibleWidth(p.red('abc'))).toBe(3);
    expect(visibleWidth('🔴 a')).toBe(4);
    expect(visibleWidth('✅')).toBe(2);
  });

  it('aligns coloured cells and right-aligns numeric columns', () => {
    const p = createPainter(true);
    const table = renderTable(
      ['Brand', 'Errors'],
      [
        [p.red('Shibori Indian'), '2'],
        ['JoyFeel', '10'],
      ],
      {
        alignRight: [1],
        painter: p,
      },
    );
    const lines = stripAnsi(table).split('\n');
    expect(lines).toEqual([
      'Brand           Errors',
      '──────────────  ──────',
      'Shibori Indian       2',
      'JoyFeel             10',
    ]);
  });
});
