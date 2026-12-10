// Risk analysis: turn raw CoinGecko + Solana data into flags, a score and a
// verdict. Pure functions over plain objects so they are unit-testable and
// every number in the memo can be traced back to an input field.

export const fmtUsd = (v) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'n/a';
  const abs = Math.abs(v);
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  if (abs >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toPrecision(3)}`;
};
export const fmtPct = (v, digits = 1) => (v === null || v === undefined || !Number.isFinite(v) ? 'n/a' : `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`);
export const fmtNum = (v) => (v === null || v === undefined || !Number.isFinite(v) ? 'n/a' : Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v));
export const median = (xs) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/**
 * @param {object} input
 * @param {object} input.coin      CoinGecko /coins/{id} payload
 * @param {object|null} input.mint Solana mint info (authorities)
 * @param {object|null} input.holders holder concentration
 * @param {object|null} input.onchain CoinGecko onchain token payload (key only)
 * @param {Array} input.pools      CoinGecko onchain pools (key only)
 * @param {Array} input.peers      /coins/markets rows for the same category
 */
export function analyze({ coin, mint = null, holders = null, onchain = null, pools = [], peers = [] }) {
  const md = coin.market_data ?? {};
  const price = md.current_price?.usd ?? null;
  const mcap = md.market_cap?.usd ?? null;
  const fdv = md.fully_diluted_valuation?.usd ?? null;
  const volume24h = md.total_volume?.usd ?? null;
  const circ = md.circulating_supply ?? null;
  const totalSupply = md.total_supply ?? null;
  const maxSupply = md.max_supply ?? null;

  const fdvMcap = fdv && mcap ? fdv / mcap : null;
  const volMcap = volume24h && mcap ? volume24h / mcap : null;
  const circPct = circ && (maxSupply || totalSupply) ? circ / (maxSupply || totalSupply) * 100 : null;

  // DEX liquidity from CoinGecko onchain pools when a key is present.
  const poolRows = (pools ?? []).map((p) => p.attributes ?? p).filter(Boolean);
  const liquidityUsd = poolRows.length
    ? poolRows.reduce((s, p) => s + Number(p.reserve_in_usd ?? p.liquidity_usd ?? 0), 0) || null
    : null;
  const liqMcap = liquidityUsd && mcap ? liquidityUsd / mcap : null;

  const flags = [];
  const add = (severity, title, detail, points) => flags.push({ severity, title, detail, points });

  // --- Liquidity & tradability ---------------------------------------------
  if (liquidityUsd !== null) {
    if (liquidityUsd < 50_000) add('critical', 'Very thin DEX liquidity', `Total pool reserves ${fmtUsd(liquidityUsd)} — a modest sell can move the price violently.`, 25);
    else if (liquidityUsd < 250_000) add('warn', 'Thin DEX liquidity', `Total pool reserves ${fmtUsd(liquidityUsd)}. Size positions accordingly.`, 12);
    else add('ok', 'DEX liquidity present', `Total pool reserves ${fmtUsd(liquidityUsd)} across ${poolRows.length} pool(s).`, 0);
  }
  if (volMcap !== null) {
    if (volMcap < 0.005) add('warn', 'Low turnover', `24h volume is ${(volMcap * 100).toFixed(2)}% of market cap — exiting may be slow or costly.`, 10);
    else if (volMcap > 1.5) add('warn', 'Extreme turnover', `24h volume is ${volMcap.toFixed(1)}x market cap — churn/wash-trading territory.`, 8);
    else add('ok', 'Healthy turnover', `24h volume is ${(volMcap * 100).toFixed(1)}% of market cap.`, 0);
  }

  // --- Valuation structure ---------------------------------------------------
  if (fdvMcap !== null) {
    if (fdvMcap > 5) add('critical', 'FDV far above market cap', `FDV/mcap = ${fdvMcap.toFixed(1)}x — most supply is not yet circulating; unlock dilution risk.`, 20);
    else if (fdvMcap > 2) add('warn', 'FDV well above market cap', `FDV/mcap = ${fdvMcap.toFixed(1)}x — meaningful future dilution.`, 10);
    else add('ok', 'FDV close to market cap', `FDV/mcap = ${fdvMcap.toFixed(2)}x.`, 0);
  }
  if (circPct !== null && circPct < 30) add('warn', 'Low circulating share', `Only ${circPct.toFixed(0)}% of supply circulates.`, 8);

  // --- Onchain control (Solana mint account) --------------------------------
  if (mint) {
    if (mint.mintAuthority) add('critical', 'Mint authority still live', `Mint authority ${short(mint.mintAuthority)} can create new supply at any time.`, 25);
    else add('ok', 'Mint authority revoked', 'No one can mint new supply.', 0);
    if (mint.freezeAuthority) add('warn', 'Freeze authority still live', `Freeze authority ${short(mint.freezeAuthority)} can freeze token accounts.`, 12);
    else add('ok', 'Freeze authority revoked', 'Token accounts cannot be frozen by an authority.', 0);
  }

  // --- Holder concentration ---------------------------------------------------
  if (holders?.top10Pct != null) {
    if (holders.top10Pct > 60) add('critical', 'Extreme holder concentration', `Top 10 token accounts hold ${holders.top10Pct.toFixed(1)}% of supply (note: pool/treasury accounts may be included).`, 20);
    else if (holders.top10Pct > 40) add('warn', 'High holder concentration', `Top 10 token accounts hold ${holders.top10Pct.toFixed(1)}% of supply.`, 10);
    else add('ok', 'Holder concentration moderate', `Top 10 token accounts hold ${holders.top10Pct.toFixed(1)}% of supply.`, 0);
  }

  // --- Momentum / drawdown context -------------------------------------------
  const athChange = md.ath_change_percentage?.usd ?? null;
  if (athChange !== null && athChange < -90) add('warn', 'Deep drawdown from ATH', `${athChange.toFixed(0)}% below all-time high (${fmtUsd(md.ath?.usd)}).`, 6);
  const ch7 = md.price_change_percentage_7d ?? null;
  if (ch7 !== null && Math.abs(ch7) > 60) add('warn', 'Violent 7d move', `${fmtPct(ch7)} in 7 days — volatility is extreme.`, 8);

  if (mcap !== null && mcap < 1_000_000) add('warn', 'Micro market cap', `Market cap ${fmtUsd(mcap)} — long-tail risk: manipulation and abandonment are common at this size.`, 10);

  const deductions = flags.reduce((s, f) => s + f.points, 0);
  const score = Math.max(0, Math.min(100, 100 - deductions));
  const verdict = score >= 80 ? 'Lower risk' : score >= 60 ? 'Moderate risk' : score >= 40 ? 'High risk' : 'Very high risk';

  // --- Peers -------------------------------------------------------------------
  const peerRows = (peers ?? []).filter((p) => p.id !== coin.id).slice(0, 8);
  const peerVolMcap = median(peerRows.map((p) => (p.total_volume && p.market_cap ? p.total_volume / p.market_cap : NaN)));

  return {
    id: coin.id, symbol: (coin.symbol ?? '').toUpperCase(), name: coin.name,
    categories: coin.categories ?? [],
    solanaAddress: coin.platforms?.solana ?? onchain?.data?.attributes?.address ?? null,
    price, mcap, fdv, volume24h, fdvMcap, volMcap, circPct, liquidityUsd, liqMcap,
    marketCapRank: coin.market_cap_rank ?? null,
    change24h: md.price_change_percentage_24h ?? null,
    change7d: ch7, change30d: md.price_change_percentage_30d ?? null,
    ath: md.ath?.usd ?? null, athChange,
    genesisDate: coin.genesis_date ?? null,
    sparkline7d: md.sparkline_7d?.price ?? [],
    mint, holders, pools: poolRows.slice(0, 5),
    flags, score, verdict,
    peers: peerRows.map((p) => ({ id: p.id, symbol: (p.symbol ?? '').toUpperCase(), name: p.name, mcap: p.market_cap, volume24h: p.total_volume, change7d: p.price_change_percentage_7d_in_currency ?? null })),
    peerMedianVolMcap: peerVolMcap,
  };
}

export const short = (addr) => (addr ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : 'n/a');
