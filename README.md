# Longtail Scout — Solana Token Due-Diligence Agent

Give it a ticker, a CoinGecko id, or a Solana mint address. It gathers live
market and onchain data, cross-checks the token's mint account on Solana,
scores the risks, compares same-category peers, and writes a short memo in
which **every figure traces back to a recorded data call**.

Built for the Superteam Earn hackathon **Long Tail: AI Agents with CoinGecko
Data** (AI Agents track), December 2026. New project, built during the
hackathon.

![BONK memo](docs/screenshot-bonk.png)
![JUP memo](docs/screenshot-jup.png)
![FARTCOIN memo](docs/screenshot-fartcoin.png)

## Quick start

Requires Node.js 20+. No dependencies to install.

```bash
git clone <this-repo> && cd longtail-scout
cp .env.example .env        # optional: add COINGECKO_API_KEY
node src/cli.mjs analyze bonk
node src/cli.mjs analyze DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 --md memo.md --html report.html
node src/cli.mjs compare bonk jupiter-exchange-solana fartcoin
node src/cli.mjs serve      # web UI at http://localhost:8787
npm test
```

It runs end-to-end **without any API key** (CoinGecko public endpoints +
Solana RPC). With a CoinGecko Analyst/Pro key in `COINGECKO_API_KEY` it also
pulls onchain DEX pool liquidity and top-holder data.

## What the agent does

1. **Resolve** — ticker / CoinGecko id / Solana mint address → one token.
2. **Gather** — price, market cap, FDV, volume, supply, ATH, 7d sparkline,
   categories (CoinGecko); mint/freeze authority and holder concentration
   (Solana RPC); DEX pools (CoinGecko onchain, key only).
3. **Cross-check & score** — deterministic rules flag thin liquidity, low or
   extreme turnover, FDV/mcap dilution, low circulating share, live mint or
   freeze authority, holder concentration, deep ATH drawdown, violent moves
   and micro market caps. Score 0–100 with a plain-English verdict.
4. **Compare** — same-category peers (e.g. Solana Meme) with median
   volume/mcap context.
5. **Report** — terminal summary, Markdown memo, self-contained HTML report,
   or JSON — each with a **Sources** section listing every API/RPC call made.
6. **Watch** — `watch add <token>` then `watch` re-runs the pipeline and
   diffs score, price and flags against the last snapshot, so it can run
   unattended on a schedule (cron) and only surface changes.

Sample memos generated from live data are in [`samples/`](samples/)
(BONK 94/100, JUP 90/100, FARTCOIN 94/100 at generation time).

## How CoinGecko API is used

CoinGecko data is the core of the product — every market figure, peer row and
sparkline comes from it, and the memo cites the exact endpoints called:

| Endpoint | Used for |
|---|---|
| `GET /search` | resolve ticker/name → coin id |
| `GET /coins/{id}` | price, mcap, FDV, volume, supply, ATH, categories, sparkline |
| `GET /coins/solana/contract/{address}` | resolve a Solana mint address → coin |
| `GET /coins/markets?category=…` | same-category peer comparison |
| `GET /onchain/networks/solana/tokens/{address}` | onchain token info (Analyst key) |
| `GET /onchain/networks/solana/tokens/{address}/pools` | DEX pool liquidity (Analyst key) |
| `GET /onchain/networks/solana/tokens/{address}/top_holders` | holder data (Analyst key) |

With `COINGECKO_API_KEY` set, requests go to `pro-api.coingecko.com` with the
`x-cg-pro-api-key` header; without it, to the public API. Responses are
cached for 5 minutes and rate-limit (429) responses are retried with backoff.
Data by CoinGecko, attributed in every report.

## How Solana is used

- Tokens are resolved and analysed by their **Solana mint address**
  (`platforms.solana` from CoinGecko, or a pasted address).
- The agent reads the **mint account** via Solana JSON-RPC
  (`getAccountInfo`): live mint authority = inflation risk, live freeze
  authority = confiscation risk.
- **Holder concentration** from `getTokenSupply` + `getTokenLargestAccounts`
  (top 1/10/20 share of supply), with an honest note when the public RPC
  rate-limits that call.
- DEX liquidity is Solana onchain data via CoinGecko's onchain endpoints
  (`networks/solana`), and every memo links the mint on Solscan.

## Architecture

```
src/coingecko.mjs  CoinGecko client (key-optional, cached, traced)
src/solana.mjs     Solana RPC reads (mint authority, holders)
src/agent.mjs      pipeline: resolve -> gather -> cross-check -> score
src/analyze.mjs    pure scoring/flags (unit-tested)
src/report.mjs     Markdown + HTML memo rendering
src/cli.mjs        analyze / compare / watch / serve
test/              node --test unit tests for the scoring rules
samples/           memos generated from live data
docs/              screenshots
```

Zero runtime dependencies: Node's built-in `fetch`, `http` and test runner.

## Demo script (≤3 minutes)

1. (0:00) Problem: long-tail Solana tokens are where people get rugged;
   checking one properly takes six tabs. Longtail Scout does it in one command.
2. (0:20) `node src/cli.mjs analyze bonk --html report.html` — open the
   report: score, snapshot cards, sparkline, flags with numbers.
3. (1:00) Paste a raw mint address instead of a ticker — same memo, resolved
   via CoinGecko contract lookup; point at mint/freeze authority checks read
   from Solana itself.
4. (1:40) `compare bonk jupiter-exchange-solana fartcoin` — ranked verdicts;
   note JUP's FDV dilution flag.
5. (2:10) `watch add` + `watch` — unattended re-checks that diff score/flags.
6. (2:35) Sources section: every figure traces to a CoinGecko endpoint or a
   Solana RPC call. Close on the verdict line.

## Caveats

- Risk score is a transparent heuristic, not financial advice.
- Top-holder share includes pool/treasury accounts and can overstate
  concentration; the memo says so.
- Public Solana RPC rate-limits `getTokenLargestAccounts`; set
  `SOLANA_RPC_URL` to a dedicated endpoint or add a CoinGecko key for
  reliable holder data.

## License

MIT. Data by CoinGecko.
