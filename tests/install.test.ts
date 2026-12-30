import { describe, expect, it } from 'vitest';
import { insideApp, outside, whereIs } from '../src/client/InstallApp';

const S23 = 'Mozilla/5.0 (Linux; Android 14; SM-S916N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const url = 'https://annexation.example/?join=AB12&install=1';

describe('installing the app', () => {
  it('leaves real browsers alone', () => {
    for (const ua of [S23, IPHONE, S23.replace('Chrome/', 'SamsungBrowser/27.0 Chrome/')]) { expect(insideApp(ua)).toBeNull(); expect(outside(ua, url)).toBeNull(); }
    expect(whereIs(S23)).toBe('android'); expect(whereIs(IPHONE)).toBe('ios'); expect(whereIs('Mozilla/5.0 (Windows NT 10.0)')).toBe('desktop');
  });
  it('leads out of apps that cannot install, with the room code kept', () => {
    expect(outside(S23 + ';KAKAOTALK 2410680', url)).toBe('kakaotalk://web/openExternal?url=' + encodeURIComponent(url));
    expect(outside(IPHONE + ' Line/14.0.0', url)).toBe(url + '&openExternalBrowser=1');
    expect(outside(S23 + ' Instagram 350.0', url)).toMatch(/^intent:\/\/annexation\.example\/\?join=AB12&install=1#Intent;scheme=https;package=com\.android\.chrome;/);
    expect(insideApp(IPHONE + ' Instagram 350.0')).toBe('other'); expect(outside(IPHONE + ' Instagram 350.0', url)).toBeNull();   // only the person can leave it there
  });
});
