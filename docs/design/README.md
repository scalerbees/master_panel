# Screen designs

The seven screens of the Scalerbees seller panel as static HTML, exported from the design canvas on 23 Dec 2026.
Open any file in a browser. Every name and number in them is sample data, the same as SPEC.md section 15.

| File | Screen (SPEC.md section 4) | Who sees it |
|---|---|---|
| `login.html` | S1 Login | Everyone |
| `home.html` | S2 Home | Seller; team in view-as |
| `pnl.html` | S3 P&L | Seller |
| `pnl-view-as.html` | S3 P&L with the view-as strip | Team |
| `history.html` | S4 History | Seller; team in view-as |
| `master.html` | S5 Master panel | Team |
| `seller-setup.html` | S6 Seller setup | Team admins |
| `tokens.css` | Colours, fonts, corner sizes | |

## How to use them

- Match the layout, spacing, colours, type and wording. SPEC.md sections 4.1 and 4.2 describe the same screens in words.
- They are references, not code to paste in. Styles are inline so each file stands alone; in the app, build components and use the values in `tokens.css`.
- Fonts are Hanken Grotesk and Instrument Serif, loaded here from Google Fonts. Self-host them in the app.
- The files link to each other, so the flow can be clicked through: Login to Home, the menu, All sellers to a seller's P&L, the pencil to Seller setup. The seller switcher on `pnl-view-as.html` opens.
- Buttons and form fields are real elements with labels. Keep that: every control reachable by keyboard, touch targets at least 44 px.
- Tables are plain HTML tables: row labels left, numbers right, no vertical lines.

## Not drawn

Build these from the same parts:

- The monthly P&L: the same two tables, one column per month.
- Home and History opened by the team: the same pages with the gold view-as strip of `pnl-view-as.html`.
- Add seller: `seller-setup.html` with empty fields; the Seller ID appears once the seller is saved.
- The second Shopify connection kind (Existing app token), the set-password dialog, and the states listed in SPEC.md section 9.2 that the sample does not show (No access, a locked login, a failed connection).
- Empty, loading and error states.
- Phone layouts. The files are fluid and are meant to reflow: cards stack and wide tables scroll sideways inside their card. They were checked at desktop width only, so check each page at phone width when building.
