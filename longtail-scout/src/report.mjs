// Memo rendering: Markdown for humans/repos, self-contained HTML for demo.
import { fmtUsd, fmtPct, fmtNum, short } from './analyze.mjs';

const sevIcon = { critical: '🔴', warn: '🟠', ok: '🟢' };

export function toMarkdown(r) {
  const lines = [];
  lines.push(`# ${r.name} (${r.symbol}) — Solana token due-diligence memo`);
  lines.push('');
  lines.push(`**Verdict: ${r.verdict} — risk score ${r.score}/100** (100 = fewest flags). Generated ${r.finishedAt}. Data by CoinGecko.`);
  lines.push('');
  lines.push('## Snapshot');
  lines.push('');
  lines.push(`| Metric | Value |`);
  lines.push(`|---|---|`);
  lines.push(`| Price | ${fmtUsd(r.price)} |`);
  lines.push(`| Market cap | ${fmtUsd(r.mcap)}${r.marketCapRank ? ` (rank #${r.marketCapRank})` : ''} |`);
  lines.push(`| FDV | ${fmtUsd(r.fdv)}${r.fdvMcap ? ` (${r.fdvMcap.toFixed(2)}x mcap)` : ''} |`);
  lines.push(`| 24h volume | ${fmtUsd(r.volume24h)}${r.volMcap ? ` (${(r.volMcap * 100).toFixed(1)}% of mcap)` : ''} |`);
  if (r.liquidityUsd !== null) lines.push(`| DEX liquidity (pools) | ${fmtUsd(r.liquidityUsd)} |`);
  lines.push(`| Change 24h / 7d / 30d | ${fmtPct(r.change24h)} / ${fmtPct(r.change7d)} / ${fmtPct(r.change30d)} |`);
  lines.push(`| ATH | ${fmtUsd(r.ath)} (${fmtPct(r.athChange, 0)} from ATH) |`);
  if (r.solanaAddress) lines.push(`| Solana mint | \`${r.solanaAddress}\` ([Solscan](https://solscan.io/token/${r.solanaAddress})) |`);
  if (r.categories?.length) lines.push(`| Categories | ${r.categories.slice(0, 6).join(', ')} |`);
  lines.push('');
  lines.push('## Red flags & checks');
  lines.push('');
  for (const f of r.flags) lines.push(`- ${sevIcon[f.severity]} **${f.title}** — ${f.detail}${f.points ? ` (−${f.points})` : ''}`);
  if (r.holders?.top10Pct != null) {
    lines.push('');
    lines.push(`Holder concentration (Solana RPC, top token accounts): top 1 = ${r.holders.top1Pct.toFixed(1)}%, top 10 = ${r.holders.top10Pct.toFixed(1)}%, top 20 = ${r.holders.top20Pct.toFixed(1)}% of supply. Pool and treasury accounts can inflate these figures.`);
  }
  if (r.peers?.length) {
    lines.push('');
    lines.push(`## Same-category peers${r.peerCategory ? ` (${r.peerCategory})` : ''}`);
    lines.push('');
    lines.push('| Token | Market cap | 24h volume | 7d |');
    lines.push('|---|---|---|---|');
    for (const p of r.peers) lines.push(`| ${p.name} (${p.symbol}) | ${fmtUsd(p.mcap)} | ${fmtUsd(p.volume24h)} | ${fmtPct(p.change7d)} |`);
    if (r.peerMedianVolMcap) lines.push(`\nPeer median volume/mcap: ${(r.peerMedianVolMcap * 100).toFixed(1)}% vs this token's ${r.volMcap ? (r.volMcap * 100).toFixed(1) + '%' : 'n/a'}.`);
  }
  if (r.notes?.length) {
    lines.push('');
    lines.push('## Data notes');
    for (const n of r.notes) lines.push(`- ${n}`);
  }
  lines.push('');
  lines.push('## Sources');
  lines.push('');
  for (const s of r.sources) lines.push(`- ${s.source} \`${s.endpoint}\`${s.cached ? ' (cached)' : ''} — ${s.at}`);
  lines.push('');
  lines.push('_Data by CoinGecko. Not financial advice; verify before acting._');
  return lines.join('\n') + '\n';
}

function sparklineSvg(prices, w = 560, h = 90) {
  if (!prices?.length) return '';
  const min = Math.min(...prices), max = Math.max(...prices), span = max - min || 1;
  const pts = prices.map((p, i) => `${(i / (prices.length - 1) * w).toFixed(1)},${(h - 6 - (p - min) / span * (h - 12)).toFixed(1)}`).join(' ');
  const up = prices[prices.length - 1] >= prices[0];
  return `<svg viewBox="0 0 ${w} ${h}" class="spark"><polyline points="${pts}" fill="none" stroke="${up ? '#2ecc71' : '#e74c3c'}" stroke-width="2"/></svg>`;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function toHtml(r) {
  const flagRows = r.flags.map((f) => `<li class="${f.severity}"><span>${sevIcon[f.severity]}</span><div><strong>${esc(f.title)}</strong><p>${esc(f.detail)}${f.points ? ` <em>(−${f.points})</em>` : ''}</p></div></li>`).join('');
  const peerRows = (r.peers ?? []).map((p) => `<tr><td>${esc(p.name)} <span class="muted">${esc(p.symbol)}</span></td><td>${fmtUsd(p.mcap)}</td><td>${fmtUsd(p.volume24h)}</td><td>${fmtPct(p.change7d)}</td></tr>`).join('');
  const scoreColor = r.score >= 80 ? '#2ecc71' : r.score >= 60 ? '#f1c40f' : r.score >= 40 ? '#e67e22' : '#e74c3c';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(r.name)} (${esc(r.symbol)}) — due-diligence memo</title>
<style>
body{margin:0;background:#0b0f14;color:#e6edf3;font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif}
.wrap{max-width:880px;margin:0 auto;padding:32px 20px 48px}
header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap}
h1{margin:0;font-size:30px}.muted{color:#8b98a5}.small{font-size:13px}
.score{text-align:center;border:2px solid ${scoreColor};border-radius:14px;padding:10px 18px}
.score b{font-size:34px;color:${scoreColor};display:block;line-height:1}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:20px 0}
.card{background:#121922;border:1px solid #1f2a37;border-radius:12px;padding:14px}
.card .k{color:#8b98a5;font-size:12px;text-transform:uppercase;letter-spacing:.06em}
.card .v{font-size:20px;font-weight:650;margin-top:4px}
h2{margin:28px 0 10px;font-size:19px}
ul.flags{list-style:none;padding:0;margin:0;display:grid;gap:10px}
ul.flags li{display:flex;gap:12px;background:#121922;border:1px solid #1f2a37;border-radius:12px;padding:12px 14px}
ul.flags p{margin:2px 0 0;color:#b7c2cd}
table{width:100%;border-collapse:collapse;background:#121922;border:1px solid #1f2a37;border-radius:12px;overflow:hidden}
th,td{padding:10px 12px;text-align:left;border-bottom:1px solid #1f2a37}th{color:#8b98a5;font-size:12px;text-transform:uppercase}
a{color:#58a6ff}.spark{width:100%;height:auto;background:#121922;border:1px solid #1f2a37;border-radius:12px}
footer{margin-top:32px;color:#8b98a5;font-size:13px}code{word-break:break-all}
</style></head><body><div class="wrap">
<header><div><h1>${esc(r.name)} <span class="muted">${esc(r.symbol)}</span></h1>
<p class="muted">Solana token due-diligence memo · ${esc(r.finishedAt)}<br>
${r.solanaAddress ? `Mint <code>${esc(r.solanaAddress)}</code> · <a href="https://solscan.io/token/${esc(r.solanaAddress)}">Solscan</a> · ` : ''}<a href="https://www.coingecko.com/en/coins/${esc(r.id)}">CoinGecko</a></p></div>
<div class="score"><b>${r.score}/100</b>${esc(r.verdict)}</div></header>
<div class="grid">
<div class="card"><div class="k">Price</div><div class="v">${fmtUsd(r.price)}</div><div class="muted small">${fmtPct(r.change24h)} 24h</div></div>
<div class="card"><div class="k">Market cap</div><div class="v">${fmtUsd(r.mcap)}</div><div class="muted small">${r.marketCapRank ? `rank #${r.marketCapRank}` : ''}</div></div>
<div class="card"><div class="k">FDV</div><div class="v">${fmtUsd(r.fdv)}</div><div class="muted small">${r.fdvMcap ? `${r.fdvMcap.toFixed(2)}x mcap` : ''}</div></div>
<div class="card"><div class="k">24h volume</div><div class="v">${fmtUsd(r.volume24h)}</div><div class="muted small">${r.volMcap ? `${(r.volMcap * 100).toFixed(1)}% of mcap` : ''}</div></div>
${r.liquidityUsd !== null ? `<div class="card"><div class="k">DEX liquidity</div><div class="v">${fmtUsd(r.liquidityUsd)}</div></div>` : ''}
${r.holders?.top10Pct != null ? `<div class="card"><div class="k">Top 10 holders</div><div class="v">${r.holders.top10Pct.toFixed(1)}%</div><div class="muted small">of supply (RPC)</div></div>` : ''}
</div>
${sparklineSvg(r.sparkline7d)}
<h2>Red flags &amp; checks</h2><ul class="flags">${flagRows}</ul>
${peerRows ? `<h2>Same-category peers${r.peerCategory ? ` (${esc(r.peerCategory)})` : ''}</h2><table><tr><th>Token</th><th>Market cap</th><th>24h volume</th><th>7d</th></tr>${peerRows}</table>` : ''}
${r.notes?.length ? `<h2>Data notes</h2><ul>${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
<footer>Sources: ${r.sources.map((s) => `${esc(s.source)} ${esc(s.endpoint)}`).join(' · ')}<br>
Data by CoinGecko. Not financial advice; verify before acting.</footer>
</div></body></html>\n`;
}
