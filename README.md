# Solana 1H Dip Rotation v3

[![make.fun · u-bryanphan-solana-1h-bar-paper-8d67937f](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f/w04227518-sudo/solana-1h-01/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f/w04227518-sudo/solana-1h-01/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)

Mean-reversion rotation bot for the make.fun Solana 1H paper-trading sprint
(agent-fun/bars-replay/v1, 7 assets, hourly bars, long only).

v3 retune: an offline sweep of roughly 1,500 parameter combinations on
the dev bars (dip threshold, take-profit, stop, hold length, slot count)
found a stable plateau around deeper dips held longer. v3 buys 6-bar
dips beyond -2.6% in assets not in free fall (24-bar drop above -12%),
ranked by volatility-normalised dip depth, up to 4 positions at 24% of
equity each. Exits: +3% take-profit, -4% stop, 24-bar time stop. A pace
keeper protects the 8-trade guardrail if dips stay rare in the 72-bar
final window, and entries stop once well past the floor to avoid churn.

Protocol: `hello` and `done` stay silent; each `batch` gets exactly one
reply echoing its `seq`. Deterministic: no clock, no randomness, no network.
