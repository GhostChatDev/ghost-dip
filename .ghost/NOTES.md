## Lessons — Pump worker
- Node 22; no install. Run `node runner.mjs` on a private server, not Pages.
- `node --test tests/runner.test.mjs` exercises mock quotes, billing, safety limits and finalized settlement. Browser checks cover a different simulator.
- Plain JavaScript modules: strategy.mjs handles selection and simulation, wallet.mjs handles server orders, runner.mjs owns state and controls.
- A scripted offline scan bought and sold with two persisted paper records. The sandbox blocked DEX Screener; receipt time is not proof of upstream freshness. Check real coverage separately.
- Never commit secrets or serve the state directory. A pending order or unpriced AI call needs reconciliation, not a blind retry. Stop does not close positions.
