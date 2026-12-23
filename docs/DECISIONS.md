# Decisions made during the build

The spec's own decision log is Appendix A of `SPEC.md`: 63 answers, up to 23 Dec 2026. This file records what is decided after that. Newest first.

| Date | Decision | Why | Agreed by | SPEC.md sections changed |
|---|---|---|---|---|
| 23 Dec 2026 | Three tables added: `sessions`, `global_settings`, `aishyp_status_map`. `seller_settings` has one row per rate and start date. | Sign-in, all-seller settings and the status table need a home; the two rates start on different dates. | Scalerbees, with the build plan | 11 |
| 23 Dec 2026 | Hosting starts on free services: Google Cloud Run in Mumbai for the app and the worker, Neon in Singapore for the database. A timer starts the worker. | The owner wants no hosting cost until the panel grows. A worker that stops lets the free database sleep. | Scalerbees, in the project chat | 16 (O8), 17, 14 (B45) |
| 23 Dec 2026 | The code lives in the private GitHub repository scalerbees/master_panel. | It was already there and empty. | Scalerbees, in the project chat | None |
| 23 Dec 2026 | Libraries approved: Node.js 24, Next.js 16, TypeScript 6, PostgreSQL 18, Drizzle, argon2, decimal.js, Zod, Tailwind CSS 4, hand-drawn SVG graphs, write-excel-file, Vitest, Playwright. | Current, maintained versions. TypeScript 7 is not yet accepted by the code checker. | Scalerbees, in the project chat | 17 |
| 23 Dec 2026 | The P&L starts in the week and month of the went-live date, though orders are pulled from store creation. | Orders shipped before AiShyp would all show as Cancelled. | Scalerbees, in the project chat | 14 (B21) |
| 23 Dec 2026 | A cancelled AWB gets an estimated refund of the full flat fee until its ledger line arrives. Other ledger lines are passed on at their amount. | Without a ledger, profit would be one fee too low per cancelled AWB. The seller is charged Scalerbees' price, so is refunded it. | Scalerbees, in the project chat | 5.1 (M14), 14 (B22, B23), 16 (O3) |
| 23 Dec 2026 | Each order uses the shipping fee and commission in force on its created date, also when a rate changes inside a week or month. | B10 already says so; the formulas assumed one rate per period. | Scalerbees, in the project chat | 5.4.2, 14 (B24) |
| 23 Dec 2026 | A month settles on the 10th even if its last weeks are still predicted; running-week orders in a predicted month use the same predicted RTO %. | Follows P12 as written and fills the gap for the last days of a month. | Scalerbees, in the project chat | 5.4.4, 14 (B25, B26) |
| 23 Dec 2026 | A missing product cost is 25% of the price after discounts. | The spec did not say which price. | Scalerbees, in the project chat | 5.1 (M19), 14 (B27) |
| 23 Dec 2026 | A worked monthly example will be approved by the owner at M2 before it becomes a test. | Section 15 has weekly data only. | Scalerbees, in the project chat | 14 (B44) |
| 23 Dec 2026 | Fourteen clashes inside the spec are settled as rules B28 to B41. | Each was listed in the plan with the way it would be settled. | Scalerbees, in the project chat | 14 (B28 to B41) |
| 23 Dec 2026 | One plain admin page for team logins, the AiShyp status table and the audit log. Team members sign in with e-mail. | The spec needs these but no screen was drawn. | Scalerbees, in the project chat | 14 (B42, B43) |
| 23 Dec 2026 | Connecting a store also needs Protected customer data access with the address field. read_all_orders needs no approval for an app made in the seller's own organisation. | Found in Shopify's documentation on 23 Dec 2026. | Scalerbees, in the project chat | 9.1, 16 (O7) |
| 23 Dec 2026 | The worked December example is approved and is now a fixed test for monthly P&Ls. | It settles the monthly rules with numbers. | Scalerbees, on a decision card in the M2 thread | 14 (B44) |
| 24 Dec 2026 | The seller screens (M4) are built before the data pulls (M3) are finished, on the sample sellers. Everything that needs no keys is built first. | There are no API keys yet, and the owner asked to see the screens and then to have the rest closed. | Scalerbees, in the project chat and the build thread | 17 |
