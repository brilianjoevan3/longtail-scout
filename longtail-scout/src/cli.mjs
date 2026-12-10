#!/usr/bin/env node
// Longtail Scout CLI: analyze / compare / watch / serve.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { DueDiligenceAgent } from './agent.mjs';
import { toMarkdown, toHtml } from './report.mjs';
import { fmtUsd, fmtPct } from './analyze.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const flag = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : null; };
const positional = rest.filter((a, i) => !a.startsWith('--') && !(i > 0 && rest[i - 1].startsWith('--')));

async function analyzeOne(input) {
  const agent = new DueDiligenceAgent();
  return agent.run(input);
}

function printSummary(r) {
  console.log(`\n${r.name} (${r.symbol}) — ${r.verdict}, risk score ${r.score}/100`);
  console.log(`  price ${fmtUsd(r.price)} · mcap ${fmtUsd(r.mcap)} · FDV ${fmtUsd(r.fdv)} · 24h vol ${fmtUsd(r.volume24h)} · 7d ${fmtPct(r.change7d)}`);
  for (const f of r.flags.filter((x) => x.severity !== 'ok')) console.log(`  ${f.severity === 'critical' ? '🔴' : '🟠'} ${f.title}: ${f.detail}`);
  if (!r.flags.some((x) => x.severity !== 'ok')) console.log('  🟢 No red flags triggered.');
}

async function main() {
  if (cmd === 'analyze' && positional[0]) {
    const r = await analyzeOne(positional[0]);
    printSummary(r);
    if (flag('--md')) { writeFileSync(flag('--md'), toMarkdown(r)); console.log(`  memo -> ${flag('--md')}`); }
    if (flag('--html')) { writeFileSync(flag('--html'), toHtml(r)); console.log(`  report -> ${flag('--html')}`); }
    if (flag('--json')) { writeFileSync(flag('--json'), JSON.stringify(r, null, 2)); console.log(`  json -> ${flag('--json')}`); }
    if (!flag('--md') && !flag('--html') && !flag('--json')) console.log('\n' + toMarkdown(r));
  } else if (cmd === 'compare' && positional.length >= 2) {
    const rows = [];
    for (const input of positional) { const r = await analyzeOne(input); rows.push(r); printSummary(r); }
    rows.sort((a, b) => b.score - a.score);
    console.log(`\nSafest of the set: ${rows[0].name} (${rows[0].symbol}) at ${rows[0].score}/100.`);
  } else if (cmd === 'watch') {
    const file = 'watchlist.local.json';
    const list = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { tokens: [], snapshots: {} };
    if (positional[0] === 'add' && positional[1]) {
      if (!list.tokens.includes(positional[1])) list.tokens.push(positional[1]);
      writeFileSync(file, JSON.stringify(list, null, 2));
      console.log(`Watching: ${list.tokens.join(', ')}`);
    } else {
      for (const token of list.tokens) {
        const r = await analyzeOne(token);
        const prev = list.snapshots[token];
        printSummary(r);
        if (prev) {
          const dScore = r.score - prev.score;
          const newFlags = r.flags.filter((f) => f.severity !== 'ok' && !prev.flagTitles.includes(f.title));
          console.log(`  since last check: score ${dScore >= 0 ? '+' : ''}${dScore}, price ${fmtPct(prev.price ? (r.price / prev.price - 1) * 100 : null)}${newFlags.length ? `, NEW FLAGS: ${newFlags.map((f) => f.title).join('; ')}` : ''}`);
        }
        list.snapshots[token] = { score: r.score, price: r.price, at: r.finishedAt, flagTitles: r.flags.filter((f) => f.severity !== 'ok').map((f) => f.title) };
      }
      writeFileSync(file, JSON.stringify(list, null, 2));
      if (!list.tokens.length) console.log('Watchlist empty. Add one: node src/cli.mjs watch add <ticker|address>');
    }
  } else if (cmd === 'serve') {
    const port = Number(flag('--port') ?? 8787);
    createServer(async (req, res) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/analyze') {
        try {
          const r = await analyzeOne(url.searchParams.get('q') ?? '');
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify(r));
        } catch (e) {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: e.message }));
        }
        return;
      }
      const q = url.searchParams.get('q');
      let body = `<h1>Longtail Scout</h1><p>Solana token due-diligence agent. Data by CoinGecko.</p>
        <form><input name="q" placeholder="Ticker, CoinGecko id, or Solana mint address" size="52" value="${q ?? ''}">
        <button>Analyze</button></form><p>Try: bonk · jupiter-exchange-solana · DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263</p>`;
      if (q) {
        try { body = toHtml(await analyzeOne(q)); }
        catch (e) { body += `<p style="color:#e74c3c">${e.message}</p>`; }
      } else {
        body = `<!doctype html><html><head><meta charset="utf-8"><title>Longtail Scout</title>
          <style>body{background:#0b0f14;color:#e6edf3;font:16px/1.6 sans-serif;max-width:760px;margin:40px auto;padding:0 20px}
          input,button{font:inherit;padding:10px;border-radius:8px;border:1px solid #1f2a37;background:#121922;color:#e6edf3}</style></head>
          <body>${body}</body></html>`;
      }
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(body);
    }).listen(port, () => console.log(`Longtail Scout UI at http://localhost:${port}`));
  } else {
    console.log(`Longtail Scout — Solana token due-diligence agent (Data by CoinGecko)

Usage:
  node src/cli.mjs analyze <ticker|coingecko-id|solana-address> [--md memo.md] [--html report.html] [--json out.json]
  node src/cli.mjs compare <a> <b> [c...]
  node src/cli.mjs watch add <ticker|address>   # then: node src/cli.mjs watch
  node src/cli.mjs serve [--port 8787]

Env: COINGECKO_API_KEY (optional; unlocks onchain pools/holders), SOLANA_RPC_URL (optional).`);
  }
}

main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
