import { it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { setupTwoPlayer } from './helpers';
(globalThis as any).window ??= globalThis; (globalThis as any).localStorage ??= { getItem: () => null, setItem: () => {} };
const { EconomyPanel } = await import('../src/client/PolicyPanel');
import { finOf } from '../src/shared/engine/finance';
it('treasury renders', () => {
  const s = setupTwoPlayer();
  const p = s.players[0];
  p.research = ['banking', 'central_bank', 'stock_exchange'];
  const f = finOf(p); f.gdp = 30; f.inflation = 4.2; f.priceLevel = 1.08;
  f.bonds.push({ id: 'b', amount: 12.5, rate: 4.3, issued: 0, due: 8 });
  s.marketHistory = { p1: [100, 104, 101.5, 108], p2: [100, 97, 99] };
  const tre = renderToString(createElement(EconomyPanel, { s, p, view: 'treasury', setView: () => {} })).replace(/<[^>]+>/g, ' ');
  expect(tre).toContain('Print money to cut debt');
  const html = renderToString(createElement(EconomyPanel, { s, p, view: 'markets', setView: () => {} }));
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  expect(text).toContain('Shares by nation');
  expect(text).toContain('Stock indices');
  expect(html.match(/<polyline/g)?.length).toBe(2);   // one line per market
  expect(text).toContain('+6.4%');                       // last move of p1's index
});
