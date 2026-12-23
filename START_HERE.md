# Start here

This folder is everything Claude Code needs to build the Scalerbees seller panel. Version 1.1, 23 Dec 2026.

## What is in it

| File | What it is |
|---|---|
| `CLAUDE.md` | Rules Claude Code reads at the start of every session. Leave it at the top level. |
| `KICKOFF_PROMPT.md` | The first message to paste into Claude Code. |
| `docs/SPEC.md` | The full spec. It is the source of truth for the build. |
| `docs/design/` | The seven screens as HTML files, with the colours and type. Open any of them in a browser. |
| `docs/fixtures/pnl_fixtures.json` | Sample inputs and the expected P&L. They become the tests. |
| `docs/DECISIONS.md` | Empty for now. Decisions made during the build are recorded here. |
| `docs/Seller_PnL_Build_Spec_v1.1.xlsx` | The same spec as a spreadsheet with working formulas, for you to read. |

The spreadsheet is also online: https://docs.google.com/spreadsheets/d/1X1njXEP-nGLpAIujWcXdcRGa6xECR4iJGy3LgeJx-kw/edit
The screens are also on the design canvas: https://claude.ai/artifact/HgjyMgbChp67fcfpaEKKJE

## Steps

1. Open this folder in Claude Code.
2. Open `KICKOFF_PROMPT.md`, copy everything below its line, and paste it as your first message.
3. Read the plan it sends back before you let it write code. It will name the libraries, give hosting options and list its questions.
4. When it asks for access, give it one seller first.
5. After each milestone, check what it built against section 17 of `docs/SPEC.md`.

## What you will be asked for

- Your choice of hosting, from the options in its plan.
- For the first seller's Shopify store: the client ID and client secret of an app made in that store. The steps are in section 9.1 of the spec. You need a staff login with the App developer role on the seller's store, or the store owner beside you.
- From AiShyp: the key for the test server and the production server, the seller's customer code, and a few AWB numbers whose outcome you know.
- From Meta: an access token that can read the seller's ad account, and the ad account ID.

Put keys and secrets into the `.env` file Claude Code sets up. Do not paste them into the chat.

## Still open

Eight items can only be closed during the build. They are in section 16 of the spec, each with what the build does meanwhile.

| ID | Item |
|---|---|
| O1 | AiShyp tracking response |
| O2 | Key that links AiShyp to Shopify |
| O3 | AiShyp wallet ledger |
| O4 | How a cancelled AWB shows up |
| O5 | More than one AWB per order |
| O6 | Your RTO prediction logic |
| O7 | Shopify field paths and app permissions |
| O8 | Hosting |
