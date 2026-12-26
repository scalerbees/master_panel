# Scalerbees seller panel

A web panel that shows each D2C seller the weekly and monthly profit and loss of their store, and shows the Scalerbees team every seller. It is a reporting tool: data is pulled from Shopify, AiShyp and Meta into our own database, and every screen reads from that database.

- **Owner**: the Scalerbees team. They decide business rules.
- **Seller**: a D2C brand that Scalerbees runs marketing and shipping for.
- **Stack**: Next.js with TypeScript, PostgreSQL, and a worker process for scheduled jobs. The owner chose it (N07). The libraries are in SPEC.md section 17.
- **Hosting**: free services that need no payment card: Render for the app, Neon for the database, a GitHub Actions timer for the worker (B45). Nothing in the code depends on one host.

## What is in docs/

| Path | What it is |
|---|---|
| `docs/SPEC.md` | The source of truth. Read the sections that apply before changing anything. |
| `docs/design/` | The seven screens as static HTML with sample data, a README that lists them, and `tokens.css`. Match them; rebuild them in the app's own components. |
| `docs/fixtures/pnl_fixtures.json` | The test data of SPEC.md section 15 as JSON. |
| `docs/RUNBOOK.md` | Putting the panel online, adding a seller, backing up, and what to do when something fails. |
| `docs/DECISIONS.md` | Decisions made during the build. Add to it; never rewrite an entry. |
| `docs/Seller_PnL_Build_Spec_v1.1.xlsx` | The owner's readable copy of the spec. Not needed for the build. |

| Working on | Read in docs/SPEC.md |
|---|---|
| Any P&L number, order state, week or month rule | 5, 13, 15 |
| Home page, History, export, Master panel | 6, 7, 8 |
| Login, roles, view-as, Seller setup | 3, 9 |
| Pulling data from Shopify, AiShyp or Meta | 10, 12 |
| Tables and migrations | 11 |
| Screens and styling | 4, and `docs/design/` |
| What is still open, and what to do meanwhile | 16 |

IDs in the spec (M12, P09, B05, S13, Q29, F06, N09, O1, T4) are stable. Use them in code comments, test names and questions. Write them exactly: A1 and A01, S6 and S06, M2 and M02 are different things (SPEC.md section 0).

If the spec is silent or contradicts itself, stop and ask the owner. Never invent a business rule. When the owner agrees a change, record it in `docs/DECISIONS.md` and update `docs/SPEC.md` in the same commit.

## Rules that must never break

- **One seller per request (B05).** Every query is limited to one seller on the server, in one shared place in the data layer. A seller session can never read another seller's rows. View-as sets the seller for a team session and is written to the audit log. A change made for a seller is saved under the team member's own name.
- **Read-only on the sources (B17).** Never create, change or cancel anything in Shopify, AiShyp or an ad account. On AiShyp, call only `track` and `get_order_by_uuid`.
- **Screens read our database (B06).** No page or request handler calls Shopify, AiShyp or an ad platform. Pages read the Derived tables. The two exceptions are buttons a team admin presses in Seller setup: Check access and Check connection.
- **Raw first, safe re-runs (B07, B08).** Save each response in full before parsing it. Running any pull twice must leave the database unchanged the second time.
- **Money (B01, B02).** Store amounts with two decimals. Round only what is shown: each rupee row to whole rupees, half away from zero. Totals are sums of rounded rows.
- **Time (B03, B04).** Store timestamps in UTC. Cut days, weeks (Monday to Sunday) and months in IST, Asia/Kolkata. An order belongs to the period it was created in; ad spend belongs to the day it was spent.
- **Product cost (B09).** Save the unit cost on the order item when the order is first pulled. Never overwrite it.
- **Rates by date (B10).** Shipping fee and commission are kept per seller with the date they start from. An order uses the values in force on its created date.
- **Secrets and personal data (B13, B14, B18).** Tokens, keys and client secrets are encrypted at rest, never reach the browser and are never logged. A secret is typed once and never shown again. Passwords are hashed. No customer names, phone numbers or street addresses are stored. Only team admins open Seller setup.
- **Seller ID (B19).** The panel makes it: `SB-` and eight characters from 0-9 and A-Z without I, L, O and U, shown as `SB-7K4M-2QXP`. It never changes. Login accepts any letter case, with or without the dashes.
- **Shopify access (S13, B20).** Each seller's store has its own app. Store its client ID and secret, and exchange them for a 24-hour token when one is needed. A store with an older custom app can give that app's token instead.
- **The test data is a contract.** The numbers in SPEC.md section 15 must be reproduced to the rupee. Never change an expected number to make a test pass.
- **Do not guess AiShyp.** Its response fields and status values are unknown until a live call (O1). Save real responses under `docs/samples/aishyp/` with personal data removed, and build the parser and the status table from those.

## How to work

- For anything beyond a small fix, write the plan first and wait for the owner's go-ahead.
- Ask before adding a dependency, changing a table outside a migration, or changing the stack.
- Open items in SPEC.md section 16 each say what to do meanwhile. Build that behind a setting or a single function, so it is easy to change.
- Keep the calculation engine free of database and network code, so it can be tested with the section 15 data alone.
- Build in the order of SPEC.md section 17. At the end of each milestone: run the tests, then tell the owner what was built, how to see it, and what you need from them next.
- Check current Shopify and Meta documentation for API versions, field names and the token request instead of relying on memory (O7).
- The owner puts keys and secrets into the local `.env` file. Tell them the variable names; never ask for a secret in the chat, and never commit one.
- Do not add features that are not in the spec. Suggest them at the end of a milestone.

## Commands

Needs Node.js 24 and Docker. Run these from the top folder.

| To | Run |
|---|---|
| Install the libraries | `npm install` |
| Make your `.env` file (once) | `npm run setup` |
| Start the database on this computer | `npm run db:up` |
| Run migrations | `npm run db:migrate` |
| Load the two sample sellers | `npm run db:seed` |
| Look through the tables in a browser | `npm run db:browse` |
| See the panel with the sample sellers at http://localhost:3000 | `npm run demo` |
| Run the app at http://localhost:3000 | `npm run dev` |
| Run the worker once | `npm run worker` |
| Make the first team admin login | `npm run admin:add` |
| Make a made-up seller with a login to try the panel, or delete it again | `npm run test-seller`, or `npm run test-seller -- delete` |
| Show or change a setting for all sellers | `npm run setting`, or `npm run setting -- gst_rate 0.18 2027-04-01` |
| Save cleaned sample responses from a live source (uses the keys in `.env`) | `npm run samples -- shopify`, `npm run samples -- meta`, or `npm run samples -- aishyp AWB:ORDER` |
| Run code checks and tests (needs the database) | `npm run check` |
| Run the screen tests, desktop and phone | `npx playwright install chromium` once, then `npm run test:screens` |
| Make a migration after changing `src/db/schema.ts` | `npm run db:generate` |
| Stop the database | `npm run db:down` |

Where things live: screens in `src/app/`, the calculation engine in `src/engine/`, the rows it reads in `src/data/engine-rows.ts`, source connectors in `src/connectors/`, jobs in `src/jobs/`, tables and migrations in `src/db/`. Every query for one seller goes through `asSeller` or `asJob` in `src/data/seller-scope.ts`; a new table with a `seller_id` needs the `one_seller` rule in its migration (a test checks this). What a page shows is read in `src/data/`; pages of the team use `team-pages.ts`, `seller-setup.ts` and `admin.ts`. Every page, download and action starts with `requireSeller`, `requireTeam` or `requireAdmin` (a test checks this). The code checker refuses a database or network import inside `src/engine/`, and a connector or job import inside a screen, except for the setup actions.
