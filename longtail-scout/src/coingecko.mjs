// CoinGecko API client: key-optional, cached, and fully traced.
//
// With COINGECKO_API_KEY set it talks to the Pro API (Analyst plan from the
// hackathon) and unlocks the onchain endpoints (token info, pools, holders).
// Without a key it uses the public endpoints and the agent degrades
// gracefully: every figure in the memo still comes from a recorded call.
//
// Every request is appended to `trace` so the memo can cite its sources.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PUBLIC_BASE = 'https://api.coingecko.com/api/v3';
const PRO_BASE = 'https://pro-api.coingecko.com/api/v3';

export class CoinGecko {
  constructor({ apiKey = process.env.COINGECKO_API_KEY || '', plan = process.env.COINGECKO_API_PLAN || 'pro', cacheDir = '.cache', cacheTtlMs = 5 * 60_000 } = {}) {
    this.apiKey = apiKey.trim();
    this.plan = plan;
    this.base = this.apiKey && plan !== 'demo' ? PRO_BASE : PUBLIC_BASE;
    this.cacheDir = cacheDir;
    this.cacheTtlMs = cacheTtlMs;
    this.trace = [];
    try { mkdirSync(cacheDir, { recursive: true }); } catch { /* cache is best-effort */ }
  }

  get hasKey() { return Boolean(this.apiKey); }

  headers() {
    const h = { accept: 'application/json', 'user-agent': 'longtail-scout/1.0 (Superteam Long Tail hackathon)' };
    if (this.apiKey) h[this.plan === 'demo' ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key'] = this.apiKey;
    return h;
  }

  async get(path, params = {}, { ttlMs } = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
    const url = `${this.base}${path}${qs.size ? `?${qs}` : ''}`;
    const cacheFile = join(this.cacheDir, createHash('sha256').update(url).digest('hex') + '.json');
    const ttl = ttlMs ?? this.cacheTtlMs;
    if (existsSync(cacheFile) && Date.now() - statSync(cacheFile).mtimeMs < ttl) {
      this.trace.push({ source: 'CoinGecko', endpoint: path, url, cached: true, at: new Date().toISOString() });
      return JSON.parse(readFileSync(cacheFile, 'utf8'));
    }
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, { headers: this.headers() });
        if (res.status === 429) { await sleep(1500 * (attempt + 1)); continue; }
        const body = await res.json().catch(() => null);
        this.trace.push({ source: 'CoinGecko', endpoint: path, url, status: res.status, cached: false, at: new Date().toISOString() });
        if (!res.ok) throw Object.assign(new Error(`CoinGecko ${path} -> HTTP ${res.status}`), { status: res.status, body });
        try { writeFileSync(cacheFile, JSON.stringify(body)); } catch { /* ignore */ }
        return body;
      } catch (err) {
        lastErr = err;
        if (err.status && err.status !== 429) throw err;
        await sleep(800 * (attempt + 1));
      }
    }
    throw lastErr;
  }

  // --- Market data (public + pro) -------------------------------------------
  search(query) { return this.get('/search', { query }); }
  coin(id) {
    return this.get(`/coins/${encodeURIComponent(id)}`, {
      localization: false, tickers: false, market_data: true, community_data: true, developer_data: false, sparkline: true,
    });
  }
  coinByContract(platform, address) {
    return this.get(`/coins/${platform}/contract/${encodeURIComponent(address)}`, {
      localization: false, tickers: false, market_data: true, community_data: true, developer_data: false, sparkline: true,
    });
  }
  markets({ category, ids, perPage = 20 } = {}) {
    return this.get('/coins/markets', {
      vs_currency: 'usd', category, ids: ids?.join(','), order: 'market_cap_desc',
      per_page: perPage, page: 1, sparkline: false, price_change_percentage: '24h,7d,30d',
    });
  }
  categoriesList() { return this.get('/coins/categories/list', {}, { ttlMs: 24 * 3600_000 }); }

  // --- Onchain data (key required; callers must tolerate failure) -----------
  onchainToken(address) { return this.get(`/onchain/networks/solana/tokens/${encodeURIComponent(address)}`); }
  onchainTokenPools(address) { return this.get(`/onchain/networks/solana/tokens/${encodeURIComponent(address)}/pools`); }
  onchainTopHolders(address) { return this.get(`/onchain/networks/solana/tokens/${encodeURIComponent(address)}/top_holders`); }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const isSolanaAddress = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(s).trim());
