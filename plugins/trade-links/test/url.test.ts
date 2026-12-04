import { describe, expect, it } from 'vitest';
import { checkTradeUrl, linkLeague, upgradeLegacyUrl } from '../src/shared/url';

const SEARCH = 'https://www.pathofexile.com/trade2/search/poe2/Runes%20of%20Aldur/Ab3dEf';

describe('checkTradeUrl', () => {
  it('accepts search, exchange and bulk links', () => {
    expect(checkTradeUrl(SEARCH)).toEqual({ ok: true, value: SEARCH });
    expect(checkTradeUrl('https://www.pathofexile.com/trade2/exchange/poe2/Standard/Xy12').ok).toBe(true);
    expect(checkTradeUrl('https://www.pathofexile.com/trade2/bulk/poe2/Standard').ok).toBe(true);
  });

  it('trims, encodes the league and drops the fragment', () => {
    const out = checkTradeUrl('  https://WWW.pathofexile.com/trade2/search/poe2/Runes of Aldur/Q1#top ');
    expect(out).toEqual({ ok: true, value: SEARCH.replace('Ab3dEf', 'Q1') });
  });

  it('keeps a query string', () => {
    const url = `${SEARCH}?q=%7B%7D`;
    expect(checkTradeUrl(url)).toEqual({ ok: true, value: url });
  });

  it.each([
    ['', 'Paste a trade link.'],
    ['not a url', 'That is not a web address.'],
    ['http://www.pathofexile.com/trade2/search/poe2/Standard', 'Trade links start with'],
    ['https://pathofexile.com/trade2/search/poe2/Standard', 'Trade links start with'],
    ['https://www.pathofexile.com.evil.example/trade2/search/poe2/Standard', 'Trade links start with'],
    ['https://user@www.pathofexile.com/trade2/search/poe2/Standard', 'Trade links start with'],
    ['https://www.pathofexile.com:8443/trade2/search/poe2/Standard', 'Trade links start with'],
    ['https://www.pathofexile.com/trade/search/Standard/abc', 'Trade links start with'],
    ['https://www.pathofexile.com/trade2/about', 'Only search, exchange and bulk'],
    ['https://www.pathofexile.com/trade2/search/Standard/abc', 'not for Path of Exile 2'],
    ['https://www.pathofexile.com/trade2/search/poe2', 'no league'],
    ['https://www.pathofexile.com/trade2/search/poe2/{LEAGUE}/abc', 'placeholder'],
    ['https://www.pathofexile.com/trade2/search/poe2/Standard/a/b', 'Trade links start with'],
    ['javascript:alert(1)', 'Trade links start with'],
  ])('rejects %s', (url, reason) => {
    const out = checkTradeUrl(url);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error).toContain(reason);
  });
});

describe('linkLeague', () => {
  it('reads the decoded league', () => {
    expect(linkLeague(SEARCH)).toBe('Runes of Aldur');
    expect(linkLeague('nope')).toBeNull();
  });
});

describe('upgradeLegacyUrl', () => {
  it('fills the league placeholder and moves old paths to trade2', () => {
    expect(
      upgradeLegacyUrl('https://www.pathofexile.com/trade2/search/poe2/{LEAGUE}/abc', 'Runes of Aldur'),
    ).toBe('https://www.pathofexile.com/trade2/search/poe2/Runes%20of%20Aldur/abc');
    expect(upgradeLegacyUrl('http://pathofexile.com/trade/search/poe2/Standard/abc', 'x')).toBe(
      'https://www.pathofexile.com/trade2/search/poe2/Standard/abc',
    );
  });
});
