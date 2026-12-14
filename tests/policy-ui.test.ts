import { it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { setupTwoPlayer } from './helpers';
(globalThis as any).window ??= globalThis; (globalThis as any).localStorage ??= { getItem: () => null, setItem: () => {} };
const { PolicyPanel } = await import('../src/client/PolicyPanel');
import { finOf } from '../src/shared/engine/finance';
it('treasury renders', () => {
  const s = setupTwoPlayer();
  const p = s.players[0];
  p.research = ['banking', 'central_bank', 'stock_exchange'];
  const f = finOf(p); f.gdp = 30; f.inflation = 4.2; f.priceLevel = 1.08;
  f.bonds.push({ id: 'b', amount: 12.5, rate: 4.3, issued: 0, due: 8 });
  const html = renderToString(createElement(PolicyPanel, { s, p }));
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  expect(text).toContain('Bond buyback');
});
