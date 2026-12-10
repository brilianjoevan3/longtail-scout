// The due-diligence agent: resolve -> gather -> cross-check -> score -> memo.
// It runs the same pipeline unattended (CLI, web UI, or watch mode) and keeps
// a trace of every data call so each figure in the memo is sourced.
import { CoinGecko, isSolanaAddress } from './coingecko.mjs';
import { SolanaRpc } from './solana.mjs';
import { analyze } from './analyze.mjs';

const CATEGORY_IDS = {
  'Solana Ecosystem': 'solana-ecosystem',
  'Solana Meme': 'solana-meme-coins',
  Meme: 'meme-token',
  'AI Meme': 'ai-meme-coins',
  'Dog-Themed': 'dog-themed',
};

export class DueDiligenceAgent {
  constructor(opts = {}) {
    this.cg = new CoinGecko(opts);
    this.rpc = new SolanaRpc(opts);
    this.notes = [];
  }

  async resolve(input) {
    const q = String(input).trim();
    if (isSolanaAddress(q)) {
      try {
        const coin = await this.cg.coinByContract('solana', q);
        return { coin, address: q, resolvedVia: 'CoinGecko contract lookup (Solana)' };
      } catch {
        this.notes.push('Address not found in CoinGecko coin index; falling back to onchain/RPC data only.');
        return { coin: null, address: q, resolvedVia: 'Solana address (unlisted on CoinGecko)' };
      }
    }
    // Direct CoinGecko id first (e.g. jupiter-exchange-solana), then search.
    try {
      const coin = await this.cg.coin(q.toLowerCase());
      if (coin?.id) return { coin, address: coin.platforms?.solana ?? null, resolvedVia: `CoinGecko id ${coin.id}` };
    } catch { /* fall through to search */ }
    const found = await this.cg.search(q);
    const coins = found.coins ?? [];
    const exact = coins.find((c) => c.id === q.toLowerCase())
      ?? coins.find((c) => c.symbol?.toLowerCase() === q.toLowerCase())
      ?? coins[0];
    if (!exact) throw new Error(`No CoinGecko coin matches "${q}"`);
    const coin = await this.cg.coin(exact.id);
    return { coin, address: coin.platforms?.solana ?? null, resolvedVia: `CoinGecko search -> ${exact.id}` };
  }

  async run(input) {
    const startedAt = new Date().toISOString();
    const { coin, address, resolvedVia } = await this.resolve(input);

    // Unlisted long-tail token: build a minimal coin shell from onchain data
    // so the same scoring pipeline still produces a memo.
    let coinData = coin;
    let onchain = null;
    let pools = [];
    if (address && this.cg.hasKey) {
      onchain = await this.cg.onchainToken(address).catch((e) => { this.notes.push(`Onchain token info unavailable: ${e.message}`); return null; });
      const poolRes = await this.cg.onchainTokenPools(address).catch((e) => { this.notes.push(`Onchain pools unavailable: ${e.message}`); return null; });
      pools = poolRes?.data ?? [];
    } else if (address) {
      this.notes.push('No COINGECKO_API_KEY set: onchain pool/holder endpoints skipped (public endpoints + Solana RPC used).');
    }
    if (!coinData) {
      const a = onchain?.data?.attributes ?? {};
      coinData = {
        id: address, symbol: a.symbol ?? '???', name: a.name ?? 'Unlisted Solana token',
        categories: ['Solana Ecosystem'], platforms: { solana: address },
        market_data: {
          current_price: { usd: num(a.price_usd) }, market_cap: { usd: num(a.market_cap_usd) },
          fully_diluted_valuation: { usd: num(a.fdv_usd) }, total_volume: { usd: num(a.volume_usd?.h24) },
        },
      };
    }

    const [mint, holders] = address
      ? await Promise.all([
          this.rpc.mintInfo(address).catch((e) => { this.notes.push(`Mint info unavailable: ${e.message}`); return null; }),
          this.rpc.holderConcentration(address).catch((e) => { this.notes.push(`Holder data unavailable: ${e.message}`); return null; }),
        ])
      : [null, null];

    if (address && holders?.top10Pct == null) this.notes.push('Holder concentration unavailable this run (Solana RPC rate limit on getTokenLargestAccounts); retry or set SOLANA_RPC_URL to a dedicated endpoint.');

    // Same-category peers for context (prefer the most specific Solana category).
    let peers = [];
    const catName = (coinData.categories ?? []).find((c) => CATEGORY_IDS[c]);
    if (catName) {
      peers = await this.cg.markets({ category: CATEGORY_IDS[catName], perPage: 20 })
        .catch((e) => { this.notes.push(`Peer data unavailable: ${e.message}`); return []; });
    }

    const result = analyze({ coin: coinData, mint, holders, onchain, pools, peers });
    return {
      ...result,
      input, resolvedVia, startedAt, finishedAt: new Date().toISOString(),
      peerCategory: catName ?? null,
      notes: this.notes,
      sources: [...this.cg.trace, ...this.rpc.trace],
      attribution: 'Data by CoinGecko',
    };
  }
}

const num = (v) => (v === null || v === undefined ? null : Number(v));
