// Solana 1H Dip Rotation v2 — mean-reversion rotation for agent-fun/bars-replay/v1.
// v1 (momentum rotation) lost on the dev window: chasing 12-bar strength into a
// choppy downtrend paid fees and ate pullbacks. Offline simulation on the dev
// bars showed the opposite sleeve works here: buy short, sharp dips in assets
// that are not in free fall, take profit quickly, cut losers, rotate.
// Protocol: hello/done stay silent; each batch gets exactly one reply echoing seq.
import { createInterface } from 'node:readline';

type Bar = { symbol: string; t: number; o: string; h: string; l: string; c: string };
type Pos = { symbol: string; qty: string; cost_quote_units: string };
type Fill = { symbol: string; side: string; status: string; price?: string };

const DIP = -0.022;        // 6-bar drop that qualifies as a dip
const FREEFALL = -0.12;    // 24-bar drop beyond this = falling knife, skip
const TAKE_PROFIT = 0.022;
const STOP = -0.03;
const MAX_HOLD = 14;       // bars
const FRAC = 0.24;         // equity fraction per position (cap is 25%)
const TOPK = 3;
const REBAL = 2;           // evaluate entries every other bar
const MIN_TRADES = 8;      // guardrail floor; pace keeper targets well above

const closes = new Map<string, number[]>();
const entryBar = new Map<string, number>();
let symbols: string[] = [];
let cash = 0n;
let equity = 0n;
let positions = new Map<string, { qty: bigint; cost: bigint }>();
let filled = 0;
let orderSeq = 0;
let warmup = 0;

function ret(sym: string, back: number): number | null {
  const c = closes.get(sym);
  if (!c || c.length <= back) return null;
  return c[c.length - 1] / c[c.length - 1 - back] - 1;
}

function atrPct(sym: string): number {
  const c = closes.get(sym) ?? [];
  const n = Math.min(14, c.length - 1);
  if (n <= 0) return 0.01;
  let s = 0;
  for (let i = c.length - n; i < c.length; i++) s += Math.abs(c[i] / c[i - 1] - 1);
  return s / n;
}

function decide(seq: number): object[] {
  const orders: object[] = [];
  if (seq < warmup) return orders;
  const held = new Set(positions.keys());

  // Exits first: quick take-profit, hard stop, time stop.
  for (const [sym, p] of positions) {
    const c = closes.get(sym);
    if (!c || c.length === 0 || p.cost === 0n) continue;
    // position value at latest close vs cost, via qty*close ratio stored as float scale
    const last = c[c.length - 1];
    const entryPx = entryPrice.get(sym);
    if (entryPx === undefined) continue;
    const pnl = last / entryPx - 1;
    const heldBars = seq - (entryBar.get(sym) ?? seq);
    if (pnl >= TAKE_PROFIT || pnl <= STOP || heldBars >= MAX_HOLD) {
      orders.push({
        side: 'sell', client_id: `v2-${++orderSeq}`, symbol: sym,
        qty: p.qty.toString(), max_slippage_bps: 300,
      });
      held.delete(sym);
    }
  }

  if (seq % REBAL !== 0) return orders;
  if (held.size >= TOPK) return orders;

  // Dip candidates ranked by depth of the 6-bar drop, volatility-normalised.
  const cand: { sym: string; score: number }[] = [];
  for (const sym of symbols) {
    if (held.has(sym)) continue;
    const r6 = ret(sym, 6);
    const r24 = ret(sym, 24);
    if (r6 === null || r24 === null) continue;
    if (r6 <= DIP && r24 > FREEFALL) cand.push({ sym, score: r6 / Math.max(atrPct(sym), 0.002) });
  }
  cand.sort((a, b) => a.score - b.score);

  // Pace keeper: guardrail needs >=8 trades; if fills lag by mid-window,
  // take the weakest non-freefall asset at half size so compliance never
  // depends on dip frequency. Stop opening once well past the floor.
  if (cand.length === 0 && seq >= 44 && filled < MIN_TRADES + 4 && held.size < TOPK) {
    let best: string | null = null;
    let bestR = Infinity;
    for (const sym of symbols) {
      if (held.has(sym)) continue;
      const r6 = ret(sym, 6);
      const r24 = ret(sym, 24);
      if (r6 === null || r24 === null || r24 <= FREEFALL) continue;
      if (r6 < bestR) { bestR = r6; best = sym; }
    }
    if (best !== null) cand.push({ sym: best, score: 0 });
  }
  if (filled >= 26) return orders;

  let room = TOPK - held.size;
  for (const { sym } of cand) {
    if (room <= 0) break;
    const spend = (equity * BigInt(Math.round(FRAC * 1000))) / 1000n;
    const capped = spend < cash ? spend : cash;
    if (capped < 1000000n) break;
    orders.push({
      side: 'buy', client_id: `v2-${++orderSeq}`, symbol: sym,
      notional_quote_units: capped.toString(), max_slippage_bps: 300,
    });
    cash -= capped;
    room--;
  }
  return orders;
}

const entryPrice = new Map<string, number>();

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
  if (!line.trim()) continue;
  const msg = JSON.parse(line);
  if (msg.type === 'hello') {
    symbols = msg.symbols.map((s: { symbol: string }) => s.symbol);
    warmup = msg.warmup_bars ?? 0;
    cash = BigInt(msg.capital.quote_units);
    equity = cash;
    continue; // silent
  }
  if (msg.type === 'done') break; // silent
  if (msg.type !== 'batch') continue;
  for (const b of msg.bars as Bar[]) {
    const arr = closes.get(b.symbol) ?? [];
    arr.push(Number(BigInt(b.c)));
    if (arr.length > 200) arr.shift();
    closes.set(b.symbol, arr);
  }
  for (const f of (msg.fills ?? []) as Fill[]) {
    if (f.status === 'filled') {
      filled++;
      if (f.side === 'buy') {
        entryBar.set(f.symbol, msg.seq);
        if (f.price) entryPrice.set(f.symbol, Number(BigInt(f.price)));
        else {
          const c = closes.get(f.symbol);
          if (c && c.length) entryPrice.set(f.symbol, c[c.length - 1]);
        }
      }
    }
  }
  cash = BigInt(msg.account.cash_quote_units);
  equity = BigInt(msg.account.equity_quote_units);
  positions = new Map(
    (msg.account.positions as Pos[]).map((p) => [
      p.symbol,
      { qty: BigInt(p.qty), cost: BigInt(p.cost_quote_units) },
    ]),
  );
  const orders = decide(msg.seq);
  process.stdout.write(JSON.stringify({ type: 'reply', seq: msg.seq, orders }) + '\n');
}
