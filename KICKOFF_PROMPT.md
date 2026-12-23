# Kickoff prompt for Claude Code

Before pasting: unzip the package and start Claude Code inside the folder `scalerbees-seller-panel`. `CLAUDE.md` is at its top level and everything else is under `docs/`. Then paste everything below the line as your first message.

---

I want you to build the Scalerbees seller panel with me, from this folder to a working product.

## Context

I run Scalerbees, an agency that handles marketing and shipping for D2C brands in India. I call those brands sellers. Each seller sells through a Shopify store, ships through AiShyp, and advertises on Meta. Google Ads comes later.

The panel shows each seller the profit and loss of their store, week by week and month by month: what is left of delivered sales after ad spend, shipping, our fees and product cost. Sellers sign in and see only their own store. My team signs in with their own logins, sees every seller on one master panel, and can open any seller's panel exactly as that seller sees it. Team admins also keep each seller's setup and change it on the seller's behalf: contact and billing details, ad accounts, rates, login and the Shopify connection.

The panel never talks to Shopify, AiShyp or Meta while someone is looking at a page. Scheduled jobs pull data into our own database, and every screen reads from that database. Store as much of the source data as you can, so I can add or remove views later.

## What you have

- `CLAUDE.md`: the rules that must never break, and how I want you to work.
- `docs/SPEC.md`: the full spec and the source of truth. It has the P&L rows and formulas, order states, week and month rules, screens, colours, seller setup fields, data sources, tables, refresh schedule, build rules, test data with expected results, open items, and a decision log of every answer I gave.
- `docs/design/`: the seven screens as static HTML with sample data, a README that lists them, and `tokens.css` with the colours and type. Open them in a browser and match them. They are references: rebuild them in the app's own components.
- `docs/fixtures/pnl_fixtures.json`: the test data of section 15 as JSON.
- `docs/DECISIONS.md`: where decisions made during the build are recorded.

## Step 1: read, then plan. Do not write code yet.

Read `CLAUDE.md`, all of `docs/SPEC.md` and `docs/design/README.md`, and look at the design files. Then reply with a plan and stop. The plan must have:

1. **Your understanding**, in ten lines or fewer. Include the chain from Total Orders to Net Profit, and how a predicted week differs from a settled week.
2. **Stack.** I chose Next.js with TypeScript, PostgreSQL, and a worker process for the scheduled jobs. Tell me the versions you will use and the libraries you would add for database migrations, login sessions, the job scheduler, graphs and tests, with one line on why for each. Section 17 has suggestions.
3. **Hosting.** I have not chosen it. Give me two or three options that run a web app, a worker and Postgres, with what each costs me in money and in effort.
4. **Repository layout**: the folders, and where the calculation engine, the source connectors, the jobs and the screens live.
5. **Database**: every table in section 11 with its key, the columns you would add, and the indexes that keep one seller's data apart from another's.
6. **Milestones** M0 to M7 from section 17, each with what you will show me at the end of it.
7. **Questions**: anything in the spec that is unclear or contradicts itself, and what you need from me to close the open items O1 to O8.

Wait for my go-ahead before starting milestone M0.

## Step 2: build in this order

Follow the milestones in section 17. Do not start one until the "done when" of the one before it holds.

- **M1, database.** Migrations for every table, and a seed for the sample seller in the spec (Oakline Home, SB-7K4M-2QXP) using the numbers in section 15.
- **M2, calculation engine. This is the heart of the product.** Write it as plain functions with no database and no network. Use the two layers in section 5.4: aggregate order rows into period inputs, then compute the P&L rows from those inputs. Write the tests first, from `docs/fixtures/pnl_fixtures.json`. All six weeks, the three home cards, the worked example and checks T1 to T9 must match to the rupee. If a number does not match, the code is wrong or the spec is unclear: show me, do not adjust the expected value.
- **M3, data pulls.** One connector per source, each behind an interface, each with a mode that replays saved responses so tests never call a live system.
  - Shopify: my team connects each store with an app made in the seller's own Shopify (section 9.1). You get a client ID and a client secret per seller and exchange them for an access token that lasts 24 hours (S13, B20). Pull orders by created date, order items, and cost per item. Check the current documentation for the API version, the field names and the token request before you write them (O7).
  - Meta: daily spend per ad account, stored without GST. The 18% is added in the calculation, not at storage.
  - AiShyp: start with a discovery step. I will give you a key for their test server and a few AWB numbers. Call only `track` and `get_order_by_uuid`, save the responses under `docs/samples/aishyp/` with personal data removed, and propose a status table that maps each AiShyp status to one of the order states in section 5.2. Show me the table before you build the parser.
  - The AiShyp ledger does not exist as an endpoint yet (O3). Build the ledger table and the Shipping Adjusted row so they work the day the feed arrives.
- **M4, seller screens.** Login, Home, P&L (weekly and monthly), History with export. Match `docs/design/`. Pages must work on a phone: the designs were checked at desktop width only, so show me each page at phone width too.
- **M5, team screens.** Master panel with Add seller. View-as with its gold strip, seller switcher and Edit seller setup. Seller setup with the six sections of section 9, the states in 9.2, Check access for Meta and Check connection for Shopify. Audit log. Data-health notes.
- **M6, schedule.** The jobs in section 12, in IST. Each run is logged.
- **M7, hardening.** Tests that try to read one seller's data from another seller's session and fail. Login lockout. Error handling. A short runbook that tells me how to deploy, back up, and add a seller.

## Rules I care most about

They are in `CLAUDE.md` and section 14 of the spec. The three I will check first:

1. A seller can never see another seller's data, through any page or request.
2. The panel only reads from Shopify, AiShyp and Meta. It never creates, changes or cancels anything there.
3. The P&L numbers match the spec to the rupee.

## How to work with me

- Explain choices in plain words, and give me the exact commands to run.
- Keep steps small. After each milestone tell me: what you built, how I can see it, the test results, and what you need from me next.
- When the spec and reality disagree, for example an API does not return a field the spec expects, stop. Show me what you found and give me options. Once I choose, update `docs/SPEC.md` and add a line to `docs/DECISIONS.md`.
- The open items in section 16 each say what to do meanwhile. Build that, and keep it behind a setting or one function so I can change it later.
- I will put keys and secrets into the `.env` file myself. Tell me the variable names, keep an example file that lists the names without the values, and never ask me to paste a secret into this chat or put one in a commit.
- Do not add features that are not in the spec. If you think one is worth having, tell me at the end of a milestone.

## What I will give you when you ask

- For one test seller: the Shopify store name with the client ID and client secret of an app installed on it, the AiShyp customer code, and the Meta ad account ID.
- AiShyp keys for the test server and the production server, and a few AWB numbers with a known outcome: delivered, returned, in transit, cancelled.
- A Meta access token that can read the ad account.
- My choice of hosting, after I have seen your options.

Start with step 1 now.
