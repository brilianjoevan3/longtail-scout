// Solana mainnet reads via JSON-RPC: mint/freeze authority and holder
// concentration straight from chain, so the memo's security section works
// even without a CoinGecko key. Every call is traced like the API calls.
import { sleep } from './coingecko.mjs';

export class SolanaRpc {
  constructor({ url = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com' } = {}) {
    this.url = url;
    this.trace = [];
  }

  async call(method, params) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
      const body = await res.json().catch(() => null);
      this.trace.push({ source: 'Solana RPC', endpoint: method, url: this.url, status: res.status, at: new Date().toISOString() });
      if (body?.error?.code === 429) { await sleep(1200 * (attempt + 1)); continue; }
      if (body?.error) throw new Error(`Solana RPC ${method}: ${body.error.message}`);
      return body?.result;
    }
    throw new Error(`Solana RPC ${method}: rate limited`);
  }

  /** Mint account facts: authorities, decimals, supply. */
  async mintInfo(address) {
    const r = await this.call('getAccountInfo', [address, { encoding: 'jsonParsed' }]);
    const info = r?.value?.data?.parsed?.info;
    if (!info) return null;
    return {
      mintAuthority: info.mintAuthority ?? null,
      freezeAuthority: info.freezeAuthority ?? null,
      decimals: info.decimals,
      supplyRaw: info.supply,
      program: r.value.data.program,
    };
  }

  /** Top-20 token accounts and their share of supply (best effort). */
  async holderConcentration(address) {
    const [supply, largest] = await Promise.all([
      this.call('getTokenSupply', [address]),
      this.call('getTokenLargestAccounts', [address]).catch(() => null),
    ]);
    const total = Number(supply?.value?.uiAmountString ?? supply?.value?.uiAmount ?? 0);
    if (!largest?.value?.length || !total) return { totalSupply: total || null, top: [], top1Pct: null, top10Pct: null, top20Pct: null };
    const top = largest.value.map((a) => ({ address: a.address, uiAmount: Number(a.uiAmountString ?? a.uiAmount ?? 0) }));
    const share = (n) => top.slice(0, n).reduce((s, a) => s + a.uiAmount, 0) / total * 100;
    return { totalSupply: total, top, top1Pct: share(1), top10Pct: share(10), top20Pct: share(20) };
  }
}
