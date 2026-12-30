import { describe, expect, it } from 'vitest';
import { cardLang, withCard } from '../src/server/card';

const page = '<html><head><title>Annexation Online</title></head><body></body></html>', site = 'https://game.example';
const of = (html: string, p: string) => html.match(new RegExp(`property="${p}" content="([^"]*)"`))?.[1];

describe('the card chat apps show for a link', () => {
  it('speaks the language of who asks', () => {
    expect(cardLang({ 'user-agent': 'facebookexternalhit/1.1; kakaotalk-scrap/1.0; +https://devtalk.kakao.com/' })).toBe('ko');
    expect(cardLang({ 'user-agent': 'vkShare' })).toBe('ru');
    expect(cardLang({ 'user-agent': 'Mozilla/5.0', 'accept-language': 'fr-FR,zh-CN;q=0.8,en;q=0.5' })).toBe('zh');
    expect(cardLang({ 'user-agent': 'TelegramBot' })).toBe('en');
  });
  it('has a picture and the game in a line', () => {
    const h = withCard(page, site, {}, undefined);
    expect(of(h, 'og:image')).toMatch(/^https:\/\/game\.example\/assets\/card\.jpg/);
    expect(of(h, 'og:title')).toBe('Annexation Online');
    expect(of(h, 'og:url')).toBe('https://game.example/');
    expect(h.match(/<\/head>/g)).toHaveLength(1);
  });
  it('an invitation says so and keeps its room; nothing else of the address gets in', () => {
    const h = withCard(page, site, { 'user-agent': 'kakaotalk-scrap/1.0' }, 'ABCD2345');
    expect(of(h, 'og:url')).toBe('https://game.example/?join=ABCD2345');
    expect(of(h, 'og:title')).toBe('Annexation 게임에 초대받았어요');
    for (const bad of ['"><script>', ['ABCD2345'], { a: 1 }, '']) expect(withCard(page, site, {}, bad)).toBe(withCard(page, site, {}, undefined));
  });
});
