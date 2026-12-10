# Jupiter (JUP) — Solana token due-diligence memo

**Verdict: Lower risk — risk score 90/100** (100 = fewest flags). Generated 2026-12-09T15:44:39.150Z. Data by CoinGecko.

## Snapshot

| Metric | Value |
|---|---|
| Price | $0.206 |
| Market cap | $685.25M (rank #81) |
| FDV | $1.42B (2.07x mcap) |
| 24h volume | $35.92M (5.2% of mcap) |
| Change 24h / 7d / 30d | +5.4% / -14.9% / -14.8% |
| ATH | $2.00 (-90% from ATH) |
| Solana mint | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` ([Solscan](https://solscan.io/token/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN)) |
| Categories | Decentralized Exchange (DEX), Exchange-based Tokens, Decentralized Finance (DeFi), Perpetuals, Solana Ecosystem, Launchpad |

## Red flags & checks

- 🟢 **Healthy turnover** — 24h volume is 5.2% of market cap.
- 🟠 **FDV well above market cap** — FDV/mcap = 2.1x — meaningful future dilution. (−10)
- 🟢 **Mint authority revoked** — No one can mint new supply.
- 🟢 **Freeze authority revoked** — Token accounts cannot be frozen by an authority.

## Same-category peers (Solana Ecosystem)

| Token | Market cap | 24h volume | 7d |
|---|---|---|---|
| Tether (USDT) | $171.87B | $50.54B | +0.1% |
| USDC (USDC) | $69.55B | $14.14B | +0.0% |
| Solana (SOL) | $37.25B | $3.46B | -13.1% |
| USDS (USDS) | $7.27B | $386.88M | +0.0% |
| Wrapped Bitcoin (WBTC) | $5.96B | $201.60M | -15.5% |
| Chainlink (LINK) | $5.85B | $220.24M | -14.9% |
| Coinbase Wrapped BTC (CBBTC) | $5.42B | $445.66M | -15.2% |
| Ethena USDe (USDE) | $4.58B | $35.67M | +0.0% |

Peer median volume/mcap: 6.8% vs this token's 5.2%.

## Data notes
- No COINGECKO_API_KEY set: onchain pool/holder endpoints skipped (public endpoints + Solana RPC used).
- Holder concentration unavailable this run (Solana RPC rate limit on getTokenLargestAccounts); retry or set SOLANA_RPC_URL to a dedicated endpoint.

## Sources

- CoinGecko `/coins/jupiter-exchange-solana` — 2026-12-09T15:44:37.062Z
- CoinGecko `/coins/markets` — 2026-12-09T15:44:39.149Z
- Solana RPC `getTokenLargestAccounts` — 2026-12-09T15:44:37.705Z
- Solana RPC `getAccountInfo` — 2026-12-09T15:44:37.813Z
- Solana RPC `getTokenSupply` — 2026-12-09T15:44:37.858Z

_Data by CoinGecko. Not financial advice; verify before acting._
