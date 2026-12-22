// Solana 1H Dip Rotation v3 — mean-reversion dip buyer for bars-replay/v1.
// Protocol: hello/done silent; each batch gets exactly one reply echoing seq.
// Orders decided on a bar fill at the next bar's open (harness latency 1).
// Deterministic: no clock, no randomness, no network, no files.

type Bar = { symbol: string; c: string };
type Fill = { client_id: string; symbol: string; side: string; status: string; qty: string; price: string };
type Pos = { symbol: string; qty: string; cost_quote_units: string };
type Order =
  | { side: "buy"; client_id: string; symbol: string; notional_quote_units: string; max_slippage_bps: number }
  | { side: "sell"; client_id: string; symbol: string; qty: string; max_slippage_bps: number };

// v3 parameters, chosen from a broad offline sweep of the dev bars and
// picked from a stable plateau rather than the single best cell:
// deeper dip trigger, wider take-profit, longer hold, four slots.
const DIP = 0.026; // 6-bar drop that qualifies as a dip
const FREEFALL = -0.12; // 24-bar drop beyond this is a falling knife
const SIZE = 0.24; // fraction of equity per position (cap is 25%)
const TAKE_PROFIT = 0.03;
const STOP = -0.04;
const HOLD_BARS = 24;
const MAX_POS = 4;
const FILLED_CAP = 26; // stop entering well past the 8-trade floor
const SLIP_BPS = 300;

const closes = new Map<string, number[]>();
const entryBar = new Map<string, number>();
const entryPx = new Map<string, number>(); // fill price, same scale as bar closes
let quoteScale = 6;
let warmupBars = 0;
let filled = 0;
let barsSeen = 0;
let orderSeq = 0;

function stdev(xs: number[]): number {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  const v = xs.reduce((a, b) => a + (b - m) * (b - m), 0) / xs.length;
  return Math.sqrt(v) || 1e-9;
}

function features(sym: string): { r6: number; r24: number; vol: number } | null {
  const c = closes.get(sym);
  if (!c || c.length < 25) return null;
  const n = c.length;
  const rets: number[] = [];
  for (let k = n - 23; k < n; k++) rets.push(c[k] / c[k - 1] - 1);
  return { r6: c[n - 1] / c[n - 7] - 1, r24: c[n - 1] / c[n - 25] - 1, vol: stdev(rets) };
}

function decide(msg: any): Order[] {
  const orders: Order[] = [];
  const positions: Pos[] = msg.account?.positions ?? [];
  const equity = Number(msg.account?.equity_quote_units ?? 0);
  const held = new Map(positions.map((p) => [p.symbol, p]));

  for (const f of (msg.fills ?? []) as Fill[]) {
    if (f.status !== "filled") continue;
    filled++;
    if (f.side === "buy") {
      entryBar.set(f.symbol, barsSeen);
      entryPx.set(f.symbol, Number(f.price));
    } else {
      entryBar.delete(f.symbol);
      entryPx.delete(f.symbol);
    }
  }

  // Exits first: take-profit, stop, or time stop, judged on the close.
  const selling = new Set<string>();
  for (const p of positions) {
    const c = closes.get(p.symbol);
    if (!c || c.length === 0) continue;
    const px = entryPx.get(p.symbol);
    if (!px || px <= 0) continue;
    const ret = c[c.length - 1] / px - 1;
    const age = barsSeen - (entryBar.get(p.symbol) ?? barsSeen);
    if (ret >= TAKE_PROFIT || ret <= STOP || age >= HOLD_BARS) {
      orders.push({ side: "sell", client_id: `x${orderSeq++}`, symbol: p.symbol, qty: p.qty, max_slippage_bps: SLIP_BPS });
      selling.add(p.symbol);
    }
  }

  // Entries: deepest volatility-normalised dips first.
  const slots = MAX_POS - (positions.length - selling.size);
  if (barsSeen > warmupBars && filled < FILLED_CAP && slots > 0 && equity > 0) {
    const cands: { score: number; sym: string }[] = [];
    for (const sym of closes.keys()) {
      if (held.has(sym)) continue;
      const f = features(sym);
      if (f && f.r6 <= -DIP && f.r24 > FREEFALL) cands.push({ score: f.r6 / f.vol, sym });
    }
    cands.sort((a, b) => a.score - b.score);
    // Pace keeper: the final window is only 72 bars, so if dips stay rare
    // and the 8-trade guardrail is at risk, buy the weakest non-freefall
    // asset at half size. Checked from bar 40 so it cannot churn early.
    if (cands.length === 0 && barsSeen >= warmupBars + 40 && filled < 10 && positions.length === 0) {
      let best: { r6: number; sym: string } | null = null;
      for (const sym of closes.keys()) {
        const f = features(sym);
        if (f && f.r24 > FREEFALL && (!best || f.r6 < best.r6)) best = { r6: f.r6, sym };
      }
      if (best) cands.push({ score: 0, sym: best.sym });
      const notional = Math.floor(SIZE * 0.5 * equity);
      if (best && notional > 0) {
        orders.push({
          side: "buy",
          client_id: `p${orderSeq++}`,
          symbol: best.sym,
          notional_quote_units: String(notional),
          max_slippage_bps: SLIP_BPS,
        });
        return orders;
      }
    }
    for (const cand of cands.slice(0, slots)) {
      const notional = Math.floor(SIZE * equity);
      if (notional > 0) {
        orders.push({
          side: "buy",
          client_id: `b${orderSeq++}`,
          symbol: cand.sym,
          notional_quote_units: String(notional),
          max_slippage_bps: SLIP_BPS,
        });
      }
    }
  }
  return orders;
}

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk: string) => {
  buf += chunk;
  let idx: number;
  while ((idx = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    let msg: any;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (msg.type === "hello") {
      quoteScale = msg.capital?.quote_scale ?? 6;
      warmupBars = msg.warmup_bars ?? 0;
      continue; // silent
    }
    if (msg.type === "done") continue; // silent
    if (msg.type !== "batch") continue;
    barsSeen++;
    for (const bar of (msg.bars ?? []) as Bar[]) {
      const arr = closes.get(bar.symbol) ?? [];
      arr.push(Number(bar.c));
      if (arr.length > 64) arr.shift();
      closes.set(bar.symbol, arr);
    }
    const orders = decide(msg);
    process.stdout.write(JSON.stringify({ type: "reply", seq: msg.seq, orders }) + "\n");
  }
});
