import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, fmtUsd, median } from '../src/analyze.mjs';
import { isSolanaAddress } from '../src/coingecko.mjs';

const coin = (md) => ({ id: 'x', symbol: 'x', name: 'X', categories: [], platforms: { solana: 'Addr' }, market_data: md });

test('healthy token scores high', () => {
  const r = analyze({
    coin: coin({ current_price: { usd: 1 }, market_cap: { usd: 5e8 }, fully_diluted_valuation: { usd: 5.2e8 }, total_volume: { usd: 5e7 }, circulating_supply: 9e8, max_supply: 1e9 }),
    mint: { mintAuthority: null, freezeAuthority: null },
    holders: { top10Pct: 20 },
  });
  assert.ok(r.score >= 90, `score ${r.score}`);
  assert.equal(r.verdict, 'Lower risk');
});

test('live mint authority + thin liquidity is critical', () => {
  const r = analyze({
    coin: coin({ current_price: { usd: 0.001 }, market_cap: { usd: 5e5 }, fully_diluted_valuation: { usd: 5e6 }, total_volume: { usd: 1e3 } }),
    mint: { mintAuthority: 'SomeAuthority1111111111111111111111111111', freezeAuthority: 'Freeze111111111111111111111111111111111' },
    holders: { top10Pct: 75 },
    pools: [{ attributes: { reserve_in_usd: '20000' } }],
  });
  assert.ok(r.score < 40, `score ${r.score}`);
  assert.ok(r.flags.some((f) => f.title.includes('Mint authority')));
  assert.ok(r.flags.some((f) => f.title.includes('liquidity')));
});

test('helpers', () => {
  assert.equal(fmtUsd(1.5e9), '$1.50B');
  assert.equal(fmtUsd(null), 'n/a');
  assert.equal(median([1, 3, 2]), 2);
  assert.ok(isSolanaAddress('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'));
  assert.ok(!isSolanaAddress('bonk'));
});
