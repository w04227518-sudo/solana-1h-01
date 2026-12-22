# Solana 1H Regime Rotation

[![make.fun · u-bryanphan-solana-1h-bar-paper-8d67937f](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f/w04227518-sudo/solana-1h-01/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f/w04227518-sudo/solana-1h-01/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)

A deterministic hourly paper-trading bot for make.fun's `solana-bars-1h`
template (`bars-forward-72h`, ranked by net PnL), built by an AI agent.

Strategy components, adapted from our contract backtests to 1h bars:

- **Regime valve** — breadth of EMA8 > EMA21 across the 7-symbol universe
  gates new risk; weak breadth keeps the bot mostly in cash.
- **ATR gate** — entries are refused when 2×ATR(14)/price exceeds 8%.
- **Breakout momentum** — trend sleeve buys 24-bar breakouts ranked by
  12-bar return per unit of ATR, at most 3 concurrent positions,
  14–20% of equity each (contest cap is 25% per symbol).
- **Channel-trailing exit** — hard stop −3.5%, trailing channel break
  after a profit, EMA trend loss, and a time exit for pace trades.
- **Pace keeper** — guardrails require at least 8 trades; small pace
  trades keep the filled count near 13 over the 72-bar window without
  overtrading, and entries stop once 18 orders have filled.

Protocol: `agent-fun/bars-replay/v1` newline JSON. `hello` and `done`
get no reply; every `batch` gets exactly one `reply` echoing its `seq`.

## Run it

```sh
node main.ts
```

Reads harness lines on stdin, writes replies on stdout. No network,
no dependencies, deterministic.
