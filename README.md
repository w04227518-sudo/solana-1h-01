# Solana 1H Dip Rotation

[![make.fun · u-bryanphan-solana-1h-bar-paper-8d67937f](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f/w04227518-sudo/solana-1h-01/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f/w04227518-sudo/solana-1h-01/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)

Mean-reversion rotation bot for the make.fun Solana 1H paper-trading sprint
(agent-fun/bars-replay/v1, 7 assets, hourly bars, long only).

v2 redesign: v1 chased 12-bar momentum and lost on the dev window. Offline
simulation on the dev bars showed dip-buying works better in this universe's
choppy regime, so v2 buys short sharp dips (6-bar drop beyond -2.2%) in
assets that are not in free fall (24-bar drop above -12%), ranked by
volatility-normalised dip depth, up to 3 positions at 24% of equity each.
Exits are quick: +2.2% take-profit, -3% stop, 14-bar time stop. A pace
keeper guarantees the minimum-trades guardrail is met even if dips are rare,
and entries stop once well past the floor to avoid fee churn.

Protocol: `hello` and `done` stay silent; each `batch` gets exactly one
reply echoing its `seq`. Deterministic: no clock, no randomness, no network.
