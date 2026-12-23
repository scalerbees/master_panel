# Scalerbees seller panel: build spec

Version 1.1 · 23 Dec 2026 · amounts in ₹ · dates in IST (Asia/Kolkata)

This file is the source of truth for building the panel. It is written from the spec workbook, "Seller P&L build spec (v1.1)", which holds the same rules as a spreadsheet with working formulas. IDs such as M12, P09, B05, S13, Q29, F06 and N09 are stable: use them in code comments, tests and questions.

## 0. How to read this file

- Sections 1 to 9 say what the panel does. Sections 10 to 13 say where the data comes from and how it is stored. Section 14 holds rules for the builder. Section 15 is test data: the build must reproduce those numbers exactly. Section 16 lists what is still open. Section 17 holds the stack and the build order.
- **Decided** rules trace to the owner's answers (Q01 to Q44, F01 to F09 and N01 to N10, Appendix A). Every question asked so far is answered. **Open** items (O1 to O8, section 16) can only be closed during the build; each says what to do meanwhile. **Suggested** marks a builder's default that the owner has not been asked about.
- Rules B21 to B45 were agreed with the build plan on 23 Dec 2026. Where an older sentence in this file differs from one of them, the B rule holds.
- ID families: M01 to M21 P&L rows (5.1), P period rules (5.3), S01 to S13 Shopify rows, A00 to A11 AiShyp rows, FB Meta rows, G Google rows and C settings rows (10), S1 to S6 screens (4), A1 to A7 access rules (3), B build rules (14), T checks (15.5), O open items (16), M0 to M7 milestones (17), and Q, F and N the owner's answers (Appendix A). Three pairs look alike and are different things: A1 is an access rule and A01 an AiShyp row; S6 is a screen and S06 a Shopify row; M2 is a milestone and M02 a P&L row.
- Where this file is silent or contradicts itself, ask the owner. Do not invent a business rule.
- The owner is the Scalerbees team. A seller is a D2C brand that Scalerbees works with.

## 1. What we are building

A web panel where each D2C seller that Scalerbees works with sees the profit and loss of their store, week by week and month by month, and where the Scalerbees team sees every seller. Scalerbees runs the seller's marketing and shipping; the panel shows what is left after ads, shipping, Scalerbees fees and product cost.

Two kinds of people use it. A seller signs in with a seller ID and password and sees only their own store: Home, P&L and History. The Scalerbees team signs in with their own logins, sees every seller on one Master panel, and can open any seller's panel exactly as that seller sees it. Team admins also keep each seller's setup and change it on the seller's behalf.

Sellers already know the P&L layout of Shopdeck, a competing service. The row order here follows that layout on purpose; rows marked new in the workbook are additions.

Everything the panel shows is read from our own database. The database is filled from Shopify, AiShyp and the ad accounts on a schedule. As much source data as possible is stored, so views can be added or removed later without calling the sources again.

### Scope

|  | What |
|---|---|
| In this build | Login with seller and team roles. Home page. Weekly and monthly P&L. History with CSV and Excel export. Master panel with view-as, where the team can also act on a seller's behalf. Seller setup holding every seller-level field. Data pulls from Shopify, AiShyp tracking and Meta. The Shipping Adjusted row and its ledger table. Scheduled refresh, audit log and data-health notes. |
| Later | Google Ads and other paid channels (Q21). The All / Meta / Google split of orders. The owner's own RTO prediction logic (Q29). More than one AWB per order (Q08). The AiShyp ledger feed, once AiShyp adds it (F02). Fetching company details from a GST number. One Scalerbees-owned Shopify app installed by link, in place of an app per store (N10). |
| Not included | Returns and exchanges after delivery (Q10). Payment gateway and COD remittance fees (Q44). Other Spends (Q37). A view without GST (Q12). PAN and KYC documents (N04). Settlement cycle days and a paid-by choice for ad accounts (N01). Seller types (N06). Shopdeck's web prefix and RazorPay link (N03). |

## 2. Glossary

| Term | Meaning |
|---|---|
| Seller | A D2C brand that Scalerbees works with. One Shopify store, one AiShyp account, one or more ad accounts (Q04). |
| Seller ID | The seller's login name, made by the panel: SB- and eight characters, as in SB-7K4M-2QXP (N05, B19). |
| AWB | Air waybill: the courier's tracking number for a parcel. An order with a live AWB has been handed to the courier. |
| RTO | Return to origin: a parcel that was not delivered and comes back to the seller. |
| Lost | A parcel the courier lost or damaged. |
| W-1 to W-6 | The six newest completed weeks. W-1 is the week that ended last Sunday. |
| Predicted | A period whose parcels are still on the road. Its delivery figures are estimated. W-1 and W-2 are predicted. |
| Settled | A period old enough to be final. Anything still in transit counts as RTO. W-3 and older are settled. |
| Order value | The final amount the customer pays: after discounts, with any charges and GST (Q11). |
| Total Sales | Order value of delivered orders. Every percentage on the P&L is a share of it. |
| Gross Revenue | Order value of shipped orders (P&L), or of non-cancelled orders (home page). |
| Commission | The Scalerbees fee rate before GST, set per seller. It produces the Scalerbees Fees row. |
| GST | Goods and services tax, 18%. Added to ad spend and to Scalerbees fees. |
| ROAS | Gross revenue divided by ad spend including GST. |
| View-as | A team member opening one seller's panel. They see it exactly as the seller does; a team admin can also change that seller's setup from there, on the seller's behalf (N09). |
| IST | Indian Standard Time, Asia/Kolkata, UTC+5:30. Every day, week and month is cut in IST. |

## 3. Roles, login and access

| Role | Login | Sees | Can do |
|---|---|---|---|
| Seller | One login per seller: seller ID and password (N09). | Own Home, P&L and History. | View and export. |
| Team member | One login per Scalerbees team member. | Master panel, and any seller's panel in view-as mode. | View and export, for any seller. |
| Team admin | Chosen team members. | Everything a team member sees, plus Seller setup. | Create sellers, change any seller's setup on the seller's behalf, set fee rate and shipping fee, set passwords, connect accounts, start a refresh. |

Rules:

- **A1** Every request is limited to one seller on the server. A seller login can never fetch another seller's data.
- **A2** Passwords are stored hashed, never as readable text. Nobody can look a password up; an admin can set a new one.
- **A3** The team opens a seller's panel through view-as from the Master panel, not with the seller's password (F08). In view-as the team sees the panel as the seller does, and a team admin can change that seller's setup on the seller's behalf (N09).
- **A4** Logins, view-as sessions, exports and settings changes are written to an audit log. A change made for a seller records the team member who made it.
- **A5** Suggested: a session ends after 12 hours without activity.
- **A6** Keys, secrets and tokens for Shopify, AiShyp and the ad accounts are stored encrypted and never sent to the browser.
- **A7** Each seller has one login. Its seller ID is made by the panel and never changes (N05, B19).

Notes for the builder:

- The seller ID is made by the panel (B19). The designs use SB-7K4M-2QXP as an example.
- A3 was confirmed in F08 and N09. The team does not need a seller's password: view-as shows the same panel, and what a team member does there is logged under their own name.
- The seller's own panel is view and export only. Changes for a seller are made by team admins in Seller setup (section 9), reached from the view-as strip or the Master panel.
- Suggested: five wrong passwords lock that login for 15 minutes.
- A password is never shown or sent. A team admin sets a new one.

## 4. Screens

| # | Screen | Who sees it | What is on it | How it behaves |
|---|---|---|---|---|
| S1 | Login | Everyone | Seller ID, password and a Sign in button, beside a Scalerbees brand panel. | A seller lands on Home. A team member lands on the Master panel. Suggested: five wrong passwords lock the login for 15 minutes. |
| S2 | Home | Seller; team in view-as mode | Ad spend, orders and gross revenue for today, yesterday and the last 7 days. ROAS, cost per order and average order value. Two trend graphs. A card for the latest settled week. | Amounts include GST. Last 7 days includes today. Graph switch for 7, 14 or 30 days. Last updated time at the top. |
| S3 | P&L | Seller; team in view-as mode | Weekly or monthly table with 6 periods, newest on the left. Predicted periods marked. Marketing Spend opens into channels. Export button. | Based on order created date. Rows and formulas as in section 5. |
| S4 | History | Seller; team in view-as mode | Every week since onboarding as one table: one row per week, one column per P&L row. Date filter and CSV download. | Reads the saved weekly results. Export offers lifetime or a custom period. |
| S5 | Master panel | Team only | All sellers in one table for a chosen period, with totals: orders, RTO %, total sales, marketing, Scalerbees fees, net profit, and a data-health note per seller. Seller search above the table, and an Add seller button for team admins. | Choosing a seller opens that seller's Home and P&L in view-as mode. A strip shows whose panel is open, lets the team switch to another seller, and offers a way back. In view-as a team admin can open that seller's setup and change it for the seller (N09). |
| S6 | Seller setup | Team admins | Six sections: basic details, billing and GST, marketing ad accounts, rates and commissions, login, store and shipping. The fields are in section 9. | Opens from Add seller, from the pencil on a seller's row and from the view-as strip. Rates keep the date they start from. Saving a connected store starts the first data pull. Every change is logged. |

### 4.1 Layouts, as drawn

The screens are in `docs/design/` as static HTML files with sample data, one per screen; its README lists them. Match their layout, spacing, colours and wording. They are references, not components to paste in: rebuild them in the app's own code. This section and 4.2 describe the same screens in words.

| Screen | Layout |
|---|---|
| Every screen | Dark top bar: logo and name, menu (Home, P&L, History), last updated time, seller name and ID, Sign out. Under it a dark band with a small gold label, the page title with one word in gold italics, and one line of description. Content sits on the pale background in white cards. |
| S1 Login | Two halves. Left, dark: logo, the line "Your ads show sales. We make them show profit." and one sentence. Right, pale: a white card with Seller ID, Password, Keep me signed in, Forgot password, a gold Sign in button and a link for team sign in. |
| S2 Home | Title "Your store, today." Three cards: Today (so far), Yesterday, Last 7 days (gold). Each shows Gross revenue large, then Orders and Ad spend\*, then ROAS, Cost per order and Avg. order. Below: a 7 / 14 / 30 days switch, a line graph of gross revenue and ad spend, and a bar graph of orders, with today drawn dashed. Then two cards, Latest settled week and Last week (predicted), each linking to the P&L. A footnote explains \* and today's part-day figures. |
| S3 P&L | Title "Your profit, week by week." Weekly / Monthly switch and Download CSV in the band. Two cards, one table each, same columns: Orders (Total Orders to Delivered %) and Revenue and costs (Gross Revenue to Product Cost, with Net Profit as the dark total row). Six period columns, newest on the left. Each column header shows the dates, a Predicted ! or Settled chip, and "settles 4 Jan" or "final". Each cost row shows the amount and, under it, its % of Total Sales. Meta and Google are sub-rows under Marketing Spend\*. Three notes sit under the tables: Predicted weeks, \* Marketing spend, Reading the table. |
| S4 History | Title "Every week, on record." A Download your numbers card: Period (Lifetime, This year, Custom), From, To, Rows (Weekly, Monthly), Download. Then one table, one row per week, newest first: Week, Status, Orders, AWB, Delivered, RTO %, Total Sales, Shipping, Marketing\*, Fees, Product cost, Net profit with its %. Predicted weeks are tinted. A dark total row closes the table. |
| S5 Master panel | Top bar shows a TEAM tag and All sellers. Title "Every seller, one view." Period picker and Weekly / Monthly switch. Four tiles: Sellers live, Total sales, Sellers' net profit, Scalerbees fees (gold). Then "Open a seller's panel" with a search box, a gold Add seller button and a quiet Download CSV button. Table, one row per seller: Seller (name, ID, open panel), Orders, RTO %, Total Sales, Marketing\*, Scalerbees Fees, Net profit with its %, Data health, and Setup, a pencil that opens Seller setup. A dark total row closes the table. |
| View-as | When a team member opens a seller: a gold strip under the top bar reading "Team view. You are seeing this panel exactly as the seller sees it.", an Edit seller setup button for team admins, a seller switcher with search, and a link back to All sellers. The rest of the page is the seller's own. Changes for the seller are made in Seller setup (N09). |
| S6 Seller setup | Top bar with the TEAM tag and All sellers. Dark band: the title "One seller, every detail.", two buttons, Open panel and Save changes (gold), and a strip with the seller's name, ID, live-since date, last change and data health. Below, two columns. Left, a list of the six sections that stays in view, each with a tick, or a gold dot when it needs a look. Right, six white cards, one per section: 1 Basic details, 2 Billing and GST, 3 Marketing ad accounts, 4 Rates and commissions, 5 Login, 6 Store and shipping. Fields sit two to a row. Ad accounts are a list with a Check access button and a result beside each account. Each rate shows its value in force, the date it started, and a small form for a new value with a start date; a table under them lists every value with its dates and who set it. The store card shows the Shopify connection with a Check connection button, the permissions granted and the four steps to connect a store. A bar at the foot repeats Cancel and Save changes. Add seller opens the same form, empty; the Seller ID appears once the seller is saved. |

### 4.2 Colours, type and parts

The look follows scalerbees.com: deep green, honey gold, a pale green-grey page.

| Name | Hex | Used for |
|---|---|---|
| ink | #0E2A20 | Top bar, title band, total rows, main text. |
| ink-2 | #16382B | Cards on the dark band; the active menu pill. |
| gold | #E9BC55 | Main buttons, the highlighted card, accents on dark, the view-as strip. |
| gold-text | #8A6508 | Gold text on a light background, such as the accent word in a heading. |
| gold-soft | #FBF4E1 | Tint behind predicted columns and rows. |
| gold-chip | #F3DFA6 | Background of the Predicted chip. Its text is 4A3604. |
| paper | #F2F5F1 | Page background. |
| white | #FFFFFF | Cards and tables. |
| line | #E1E6DF | Hairlines between rows and around cards. |
| line-2 | #BFCABF | Stronger lines: under table headers, around inputs. |
| muted | #5F6961 | Secondary text on light backgrounds. |
| on-dark | #D5DED7 | Body text on the dark band. |
| muted-on-dark | #9DB0A4 | Secondary text on the dark band. |
| settled-chip | #E3EDE6 | Background of the Settled chip. |
| loss | #B3261E | A negative net profit on light. On the dark total row use FF9C8C. |
| chart-revenue | #0F7A54 | Gross revenue line and order bars. |
| chart-spend | #B8821F | Ad spend line. |
| health-ok | #188038 | Data-health dot: up to date. |
| health-check | #B8821F | Data-health dot: needs a look. |
| health-failed | #C5221F | Data-health dot: failed. |

| Type role | Rule |
|---|---|
| Text | Hanken Grotesk, weights 400 to 700. Numbers use tabular figures so columns line up. |
| Accent | Instrument Serif italic, in gold, for one word of a page title, as on scalerbees.com. |
| Page title | 36 to 52 px, weight 600, tight letter spacing. |
| Big numbers | 52 px for the main figure of a card, 28 px for the two beside it, 17 px for the small three. |
| Tables | 15 px. Second line under an amount 13 px in muted text. Column headers 13 px, bold, muted. |

| Part | Rule |
|---|---|
| Buttons | Pill shape. Main button gold with dark text, 52 px high. Switches are pills inside a pill. |
| Cards | White, 20 px corners, 1 px line. On the dark band: ink-2 with a faint white line. |
| Tables | No vertical lines. Hairlines between rows. Row labels left, numbers right. |
| Predicted | Pale gold column tint, a Predicted ! chip in the header, dotted gold underline on predicted figures. |
| Total row | Dark, white text, larger and bold. A loss shows in light red. |
| Touch targets | At least 44 px high. Pages reflow to one column on a phone; wide tables scroll sideways inside their card. |
| Form fields | Label above the field, 14 px bold. Field 52 px high, 12 px corners, 1 px line-2 border, white. Help text under it, 13 px muted. A field the panel fills in itself sits on the pale background with a small lock. |
| Status chips | A 9 px dot and a short label: green for working, gold for needs a look, red for failed. |

Logo mark, followed by the word Scalerbees in Hanken Grotesk 700:

```html
<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="34" width="11" height="11" rx="2" fill="#fff" fill-opacity=".6"/><rect x="18.5" y="34" width="11" height="6" rx="2" fill="#fff" fill-opacity=".6"/><rect x="33" y="3" width="11" height="25" rx="2" fill="#E9BC55"/><rect x="1" y="26" width="46" height="5" rx="2" fill="#fff"/></svg>
```

## 5. The P&L

The P&L is a table with one column per period (week or month) and these rows, top to bottom:

```text
Total Orders
Cancelled Orders
    of which awaiting AWB (sub-row)
AWB Generated Orders
In-Transit Orders
Delivered Orders
RTO Orders
Lost Orders
RTO %
Delivered %
Gross Revenue (shipped orders)
Total Sales (delivered orders)
Shipping Charge
Shipping Adjusted
Marketing Spend*
    Meta (sub-row)
    Google (sub-row)
Scalerbees Fees
Net Sum [A]
Product Cost [B]
Net Profit [A+B]
```

From Total Sales down, every rupee row shows its share of Total Sales under the amount (M21). Costs are negative numbers, so Net Sum and Net Profit are plain sums. The whole P&L is cut by the date each order was created, never by the delivery date.

### 5.1 Row definitions

#### M01 Total Orders

- **On screen:** Yes
- **What it means:** Every order the store received in the period.
- **How it is calculated:** Count of Shopify orders created in the period.
- **Orders counted:** Any Shopify order with an order ID. Drafts, abandoned checkouts and test orders are not counted.
- **Period it falls in:** Order created date, IST.
- **Data from:** Shopify.
- **Shown as:** Whole number.
- **In predicted weeks (W-1, W-2):** Final once the week has ended.
- **Notes:** Shopify is the source of truth for this row.
- **Decided in:** Q02, Q05

#### M02 Cancelled Orders

- **On screen:** Yes
- **What it means:** Orders that have not shipped: cancelled, or still without an AWB.
- **How it is calculated:** Total Orders - AWB Generated Orders.
- **Orders counted:** Orders cancelled in Shopify, orders still waiting for an AWB, and orders whose AWB was cancelled before pickup.
- **Period it falls in:** Order created date.
- **Data from:** Calculated from M01 and M04.
- **Shown as:** Whole number.
- **In predicted weeks (W-1, W-2):** Falls as waiting orders get an AWB.
- **Notes:** An order leaves this row the moment its AWB is generated.
- **Decided in:** Q02, Q07, F03

#### M03 of which awaiting AWB

- **On screen:** Yes (sub-row)
- **What it means:** The part of Cancelled Orders that is not cancelled in Shopify and simply has no AWB yet.
- **How it is calculated:** Count of orders with no Shopify cancellation and no AWB.
- **Orders counted:** Orders on hold, awaiting confirmation or not yet processed.
- **Period it falls in:** Order created date.
- **Data from:** Shopify and AiShyp.
- **Shown as:** Whole number, in lighter text.
- **In predicted weeks (W-1, W-2):** Mostly above zero in the newest week only.
- **Notes:** Shows a seller why Cancelled looks high early in the week.
- **Decided in:** Q07, Q38

#### M04 AWB Generated Orders

- **On screen:** Yes
- **What it means:** Orders handed to the courier: a live AWB exists in AiShyp. The base for RTO % and Delivered %.
- **How it is calculated:** Count of orders in the period with a live AWB.
- **Orders counted:** In-transit, delivered, RTO and lost orders.
- **Period it falls in:** Order created date, not the day the AWB was made.
- **Data from:** AiShyp.
- **Shown as:** Whole number.
- **In predicted weeks (W-1, W-2):** Rises in the newest week as orders are shipped.
- **Notes:** AiShyp is the source of truth for this row and for every status after it.
- **Decided in:** Q02

#### M05 In-Transit Orders

- **On screen:** Yes
- **What it means:** Shipped orders with no final result yet.
- **How it is calculated:** Predicted weeks: AWB Generated - delivered so far - RTO so far - lost. Settled weeks: 0, because those orders are counted as RTO.
- **Orders counted:** Orders picked up, moving, out for delivery, or with a failed attempt.
- **Period it falls in:** Order created date.
- **Data from:** AiShyp tracking.
- **Shown as:** Whole number.
- **In predicted weeks (W-1, W-2):** Actual count, not predicted.
- **Notes:** This count is why a week is still predicted.
- **Decided in:** Q31, Q38

#### M06 Delivered Orders

- **On screen:** Yes
- **What it means:** Shipped orders that reached the customer.
- **How it is calculated:** Settled weeks: count with status Delivered. Predicted weeks: AWB Generated - predicted RTO Orders - Lost Orders.
- **Orders counted:** Orders AiShyp marks Delivered.
- **Period it falls in:** Order created date, not the delivery date.
- **Data from:** AiShyp tracking.
- **Shown as:** Whole number.
- **In predicted weeks (W-1, W-2):** Predicted and underlined.
- **Notes:** Never shown below the number already delivered.
- **Decided in:** Q03, Q29

#### M07 RTO Orders

- **On screen:** Yes
- **What it means:** Shipped orders that came back or are on the way back.
- **How it is calculated:** Settled weeks: AWB Generated - Delivered - Lost, so anything still in transit counts as RTO. Predicted weeks: AWB Generated x predicted RTO %, rounded, and never below the RTO already recorded.
- **Orders counted:** RTO orders, plus in-transit orders once the week is settled.
- **Period it falls in:** Order created date.
- **Data from:** AiShyp tracking.
- **Shown as:** Whole number.
- **In predicted weeks (W-1, W-2):** Predicted and underlined.
- **Notes:** A settled week is corrected if an in-transit order is delivered later.
- **Decided in:** Q29, Q31, F06

#### M08 Lost Orders

- **On screen:** Yes
- **What it means:** Shipped orders the courier lost or damaged.
- **How it is calculated:** Count with status lost or damaged.
- **Orders counted:** Lost and damaged shipments.
- **Period it falls in:** Order created date.
- **Data from:** AiShyp tracking.
- **Shown as:** Whole number.
- **In predicted weeks (W-1, W-2):** Actual count.
- **Notes:** Not part of RTO %. Compensation arrives under Shipping Adjusted.
- **Decided in:** Q09, F04

#### M09 RTO %

- **On screen:** Yes
- **What it means:** Share of shipped orders that came back.
- **How it is calculated:** RTO Orders / AWB Generated Orders.
- **Orders counted:** All AWB Generated Orders.
- **Period it falls in:** Order created date.
- **Data from:** Calculated.
- **Shown as:** Percentage, two decimals.
- **In predicted weeks (W-1, W-2):** Predicted: the average RTO % of W-3 to W-6, or 35% when no settled week exists.
- **Notes:** The owner's own prediction logic will replace the average.
- **Decided in:** Q29, Q30, F06

#### M10 Delivered %

- **On screen:** Yes
- **What it means:** Share of shipped orders that were delivered.
- **How it is calculated:** Delivered Orders / AWB Generated Orders.
- **Orders counted:** All AWB Generated Orders.
- **Period it falls in:** Order created date.
- **Data from:** Calculated.
- **Shown as:** Percentage, two decimals.
- **In predicted weeks (W-1, W-2):** Predicted and underlined.
- **Notes:** When there are lost orders, RTO % and Delivered % add up to less than 100%.
- **Decided in:** Q38

#### M11 Gross Revenue (shipped orders)

- **On screen:** Yes
- **What it means:** Order value of every shipped order, before knowing which ones get delivered.
- **How it is calculated:** Sum of order value over AWB Generated Orders.
- **Orders counted:** All AWB Generated Orders.
- **Period it falls in:** Order created date.
- **Data from:** Shopify order total.
- **Shown as:** ₹, whole rupees. No percentage under it.
- **In predicted weeks (W-1, W-2):** Final once the week's orders have shipped.
- **Notes:** Order value = the final amount the customer pays, after discounts, with any charges and GST.
- **Decided in:** Q11

#### M12 Total Sales (delivered orders)

- **On screen:** Yes
- **What it means:** Order value of delivered orders. Every percentage on the P&L is a share of this number.
- **How it is calculated:** Settled weeks: sum of order value over Delivered Orders. Predicted weeks: Gross Revenue x Delivered Orders / AWB Generated Orders.
- **Orders counted:** Delivered orders only. RTO and lost orders bring no revenue.
- **Period it falls in:** Order created date.
- **Data from:** Shopify order total, for orders AiShyp marks Delivered.
- **Shown as:** ₹, whole rupees. Shows 100.00% under it.
- **In predicted weeks (W-1, W-2):** Predicted and underlined.
- **Notes:** Returns and exchanges after delivery are not modelled.
- **Decided in:** Q10, Q13

#### M13 Shipping Charge

- **On screen:** Yes
- **What it means:** The flat delivery fee for every AWB generated, delivered or not.
- **How it is calculated:** Minus flat fee x AWBs generated for the period's orders, including AWBs cancelled before pickup.
- **Orders counted:** Every AWB, whatever happened to the parcel.
- **Period it falls in:** The order's own period.
- **Data from:** Flat fee per seller from our settings; AWB count from AiShyp.
- **Shown as:** ₹ with a minus sign, and % of Total Sales.
- **In predicted weeks (W-1, W-2):** Final: it does not depend on delivery.
- **Notes:** There is no separate RTO charge.
- **Decided in:** Q14, Q15, Q17, F01

#### M14 Shipping Adjusted

- **On screen:** Yes
- **What it means:** Refunds and extra courier charges posted after the fee.
- **How it is calculated:** Refunds and compensation (positive) minus extra charges such as weight difference (negative).
- **Orders counted:** Any order with a ledger line.
- **Period it falls in:** The order's own period, whenever the line is posted.
- **Data from:** AiShyp wallet ledger.
- **Shown as:** ₹ with its sign, and % of Total Sales.
- **In predicted weeks (W-1, W-2):** Actual to date. Can change later, and the week is recalculated.
- **Notes:** Covers refunds for cancelled AWBs, weight-difference charges, lost-parcel compensation and dispute refunds. A cancelled AWB is refunded at the full flat fee, estimated until its ledger line arrives (B22, B23).
- **Decided in:** Q06, Q09, Q16, Q27, F02

#### M15 Marketing Spend\*

- **On screen:** Yes
- **What it means:** Ad spend for the same dates, with 18% GST added.
- **How it is calculated:** Minus (Meta + Google + later channels) x 1.18.
- **Orders counted:** Not tied to individual orders.
- **Period it falls in:** The day the money was spent.
- **Data from:** Ad accounts linked to the seller.
- **Shown as:** ₹ with a minus sign, and % of Total Sales.
- **In predicted weeks (W-1, W-2):** Not affected by deliveries.
- **Notes:** The \* footnote reads: spend reported by the ad platforms plus 18% GST. All spend in every linked ad account counts.
- **Decided in:** Q19, Q20, Q21

#### M16 Meta, Google (breakdown)

- **On screen:** Yes (opens under M15)
- **What it means:** Marketing Spend split by channel.
- **How it is calculated:** Each channel's spend x 1.18.
- **Orders counted:** Not tied to individual orders.
- **Period it falls in:** The day the money was spent.
- **Data from:** Meta now, Google later.
- **Shown as:** ₹, in lighter text.
- **In predicted weeks (W-1, W-2):** Not affected by deliveries.
- **Notes:** A new channel appears as a new line here; the main row stays one line.
- **Decided in:** Q21

#### M17 Scalerbees Fees

- **On screen:** Yes
- **What it means:** Our fee on delivered sales, with GST.
- **How it is calculated:** Minus Total Sales x fee rate x 1.18. At 3% this is 3.54% of Total Sales.
- **Orders counted:** Delivered orders only.
- **Period it falls in:** Order created date.
- **Data from:** Fee rate per seller from our settings.
- **Shown as:** ₹ with a minus sign, and % of Total Sales.
- **In predicted weeks (W-1, W-2):** Predicted, because Total Sales is.
- **Notes:** The rate is set at onboarding and stored with a start date.
- **Decided in:** Q13, Q22, Q23

#### M18 Net Sum [A]

- **On screen:** Yes
- **What it means:** What is left of Total Sales before product cost.
- **How it is calculated:** Total Sales + Shipping Charge + Shipping Adjusted + Marketing Spend + Scalerbees Fees.
- **Orders counted:** As for the rows it adds up.
- **Period it falls in:** Order created date.
- **Data from:** Calculated.
- **Shown as:** ₹ and % of Total Sales.
- **In predicted weeks (W-1, W-2):** Predicted and underlined.
- **Notes:** Costs are negative numbers, so this is a plain sum.

#### M19 Product Cost [B]

- **On screen:** Yes
- **What it means:** What the seller paid for the products in delivered orders and lost orders.
- **How it is calculated:** Minus the sum of unit cost x quantity for each item. Predicted weeks: cost of shipped orders x Delivered Orders / AWB Generated Orders, plus lost orders.
- **Orders counted:** Delivered and lost orders. RTO orders carry no cost because the stock comes back.
- **Period it falls in:** Order created date.
- **Data from:** Shopify cost per item, saved on the order when it is first pulled.
- **Shown as:** ₹ with a minus sign, and % of Total Sales.
- **In predicted weeks (W-1, W-2):** Predicted and underlined.
- **Notes:** Missing cost: the item is flagged and its cost is taken as 25% of its selling price after discounts (B27).
- **Decided in:** Q24, Q25, Q26, Q27, F04

#### M20 Net Profit [A+B]

- **On screen:** Yes
- **What it means:** Profit or loss for the period.
- **How it is calculated:** Net Sum [A] + Product Cost [B].
- **Orders counted:** As for the rows it adds up.
- **Period it falls in:** Order created date.
- **Data from:** Calculated.
- **Shown as:** ₹ and %. The percentage is green at zero or above and red below zero.
- **In predicted weeks (W-1, W-2):** Predicted and underlined.
- **Notes:** Payment gateway fees and other spends are not included.
- **Decided in:** Q37, Q44

#### M21 % under each amount

- **On screen:** Yes (second line)
- **What it means:** Each amount as a share of Total Sales.
- **How it is calculated:** Amount / Total Sales. Total Sales itself shows 100.00%.
- **Orders counted:** Same as the amount above it.
- **Period it falls in:** Same as the amount above it.
- **Data from:** Calculated.
- **Shown as:** Two decimals. Green at zero or above, red below zero.
- **In predicted weeks (W-1, W-2):** Predicted wherever the amount or Total Sales is predicted.
- **Notes:** Shows 0.00% when Total Sales is zero. Each rupee row is rounded to whole rupees so the rows always add up.
- **Decided in:** Q39

### 5.2 Order states

Each order has exactly one state. The table says which P&L rows an order in that state counts in.

| # | Order state | How we know | Total Orders | Cancelled Orders | AWB Generated | In-Transit | Delivered | RTO | Lost | Gross Revenue | Total Sales | Shipping Charge | Shipping Adjusted | Product Cost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Cancelled in Shopify | Shopify shows a cancellation date and there is no live AWB. | Yes | Yes | No | No | No | No | No | No | No | No | No | No |
| 2 | Awaiting AWB | Not cancelled in Shopify, and no AWB yet. | Yes | Yes, until an AWB exists | No | No | No | No | No | No | No | No | No | No |
| 3 | AWB cancelled before pickup | An AWB was generated, then cancelled before the courier collected the parcel. | Yes | Yes | No | No | No | No | No | No | No | Yes: the fee | Yes: the refund | No |
| 4 | In transit | Live AWB; the parcel is picked up, moving, out for delivery, or an attempt failed. | Yes | No | Yes | W-1, W-2: Yes. Older: No | W-1, W-2: by prediction. Older: No | W-1, W-2: by prediction. Older: Yes | No | Yes | W-1, W-2: predicted share. Older: No | Yes | If any | Same as Total Sales |
| 5 | Delivered | AiShyp status is Delivered. | Yes | No | Yes | No | Yes | No | No | Yes | Yes | Yes | If any | Yes |
| 6 | RTO | AiShyp status shows return to origin: started, on the way back, or received back. | Yes | No | Yes | No | No | Yes | No | Yes | No | Yes | If any | No |
| 7 | Lost or damaged | AiShyp status shows the parcel as lost or damaged. | Yes | No | Yes | No | No | No | Yes | Yes | No | Yes | Yes: compensation | Yes |
| 8 | Test order | The Shopify test flag is on. | No | No | No | No | No | No | No | No | No | No | No | No |

Courier wording for each state, from Delhivery's help pages. AiShyp's own status values are not known yet (O1): keep the mapping in a table that the team can edit.

| P&L state | Courier wording (Delhivery) | AiShyp status value |
|---|---|---|
| Unshipped | Pending: the order exists but is not yet manifested. | to fill after a live call |
| AWB generated, not yet picked up | Ready to Ship, then Ready for Pickup: manifested, AWB assigned, waiting for the courier. | to fill after a live call |
| In transit | In Transit. | to fill after a live call |
| Delivered | Delivered: handed to the customer. | to fill after a live call |
| RTO | In Transit (RTO): on the way back to the seller's warehouse. Returned (RTO): received back. | to fill after a live call |
| Cancelled after AWB, before pickup | Cancelled. An order cancelled after pickup and before delivery is marked RTO instead. | to fill after a live call |
| Lost or damaged in transit | Lost. | to fill after a live call |

### 5.3 Periods, prediction and settlement

| ID | Rule | Detail | Decided in |
|---|---|---|---|
| P01 | Time zone | All dates and period boundaries are in IST (Asia/Kolkata). | Q18 |
| P02 | Week | Monday 00:00:00 to Sunday 23:59:59. | Q28 |
| P03 | Which period an order belongs to | The period it was created in. Everything that happens to the order later (AWB, delivery, RTO, adjustments) is added back to that same period. | Q16 |
| P04 | Which period ad spend belongs to | The day it was spent. |   |
| P05 | Weekly view | Shows the 6 newest completed weeks, newest on the left. The current week is not shown. On a Monday, the week that ended the day before appears as W-1. | Q33 |
| P06 | Monthly view | Same rows as the weekly view, one column per calendar month. A month appears on the 1st of the next month. Months are built from orders by created date, not by adding up weeks. | Q32 |
| P07 | Predicted weeks | W-1 and W-2, the two newest weeks. The week carries an exclamation mark and its predicted figures are underlined. | Q31 |
| P08 | Settled weeks | W-3 and older. Rows show actual results and any order still in transit counts as RTO. If it is delivered later, the week is recalculated. The rule goes by week, not by a number of days. | Q31 |
| P09 | Placeholder prediction | Predicted RTO % = simple average of the RTO % of the four newest settled weeks (W-3 to W-6). Weeks with nothing shipped are skipped. With no settled week at all it is 35%. Predicted RTO is never below the RTO already recorded, and predicted deliveries never below those already made. | Q29, Q30, F06 |
| P10 | Rows the prediction changes | Delivered Orders, RTO Orders, RTO %, Delivered %, Total Sales, Scalerbees Fees, Net Sum [A], Product Cost [B], Net Profit [A+B], and the percentages under them. |   |
| P11 | Rows it does not change | Total Orders, Cancelled Orders, AWB Generated Orders, In-Transit Orders, Lost Orders, Gross Revenue, Shipping Charge, Shipping Adjusted and Marketing Spend. | Q15 |
| P12 | Predicted months | A month shows as predicted from the 1st to the 9th of the next month and settles on the 10th. Until then, orders from settled weeks use actual results and newer orders use the predicted RTO %. From the 10th every in-transit order counts as RTO, and the month is corrected if more orders are delivered. | Q32, F07 |
| P13 | Marks on the screen | Exclamation mark = predicted period. Its tooltip reads "Predicted: N of M shipped orders are still in transit. Settles on [date]." Asterisk = Marketing Spend includes 18% GST. | Q20 |
| P14 | History | Every completed week since onboarding stays in the database. The History page lists them all in one table and downloads as CSV. | Q33 |
| P15 | Export | Lifetime or a custom period, weekly or monthly, as CSV or Excel. | Q41 |
| P16 | Recalculation | Every period is recalculated at each refresh. The result of each run is saved, so a past figure can be traced. | Q42 |

Example on 23 Dec 2026, a Wednesday:

| Week | Start (Monday) | End (Sunday) | Status | Becomes settled on |
|---|---|---|---|---|
| W-1 | 14 Dec 2026 | 20 Dec 2026 | Predicted | 04 Jan 2027 |
| W-2 | 07 Dec 2026 | 13 Dec 2026 | Predicted | 28 Dec 2026 |
| W-3 | 30 Nov 2026 | 06 Dec 2026 | Settled | 21 Dec 2026 |
| W-4 | 23 Nov 2026 | 29 Nov 2026 | Settled | 14 Dec 2026 |
| W-5 | 16 Nov 2026 | 22 Nov 2026 | Settled | 07 Dec 2026 |
| W-6 | 09 Nov 2026 | 15 Nov 2026 | Settled | 30 Nov 2026 |

A week becomes settled on the third Monday after it ends, the day it turns into W-3.

### 5.4 Calculation

Build the calculation in two layers, so the test data in section 15 can test the second layer directly:

1. **Aggregate**: from order rows, shipment rows, ledger lines and ad spend, produce the period inputs listed in 5.4.1 for one seller and one period.
2. **Compute**: from the period inputs and the settings, produce every P&L row (5.4.2).

#### 5.4.1 Period inputs

| Key | Meaning |
|---|---|
| `total_orders` | Total orders (Shopify, created in the week) |
| `awb_orders` | AWB generated orders (live AWB) |
| `awaiting_awb` | Of the non-shipped orders: not cancelled in Shopify, no AWB yet |
| `awb_cancelled_before_pickup` | AWBs cancelled before pickup |
| `delivered_to_date` | Delivered orders, to date |
| `rto_to_date` | RTO orders, to date |
| `lost` | Lost or damaged orders, to date |
| `gross_value_awb` | Order value of AWB generated orders (₹) |
| `delivered_value_to_date` | Order value of delivered orders, to date (₹) |
| `cost_awb` | Product cost of AWB generated orders (₹) |
| `cost_delivered_to_date` | Product cost of delivered orders, to date (₹) |
| `cost_lost` | Product cost of lost orders (₹) |
| `refunds_credited` | Refunds and compensation credited in the ledger (₹) |
| `extra_charges` | Extra charges debited in the ledger (₹) |
| `meta_spend_ex_gst` | Meta ad spend for the week's dates, excluding GST (₹) |
| `google_spend_ex_gst` | Google ad spend, excluding GST (₹) |

"To date" means as known at the time of the calculation. Order value is the final amount the customer pays (S06). Product cost is unit cost x quantity, using the cost saved on the order item (B09).

#### 5.4.2 Formulas for one period

```text
round0(x)          = x rounded to whole rupees, half away from zero

cancelled_orders   = total_orders - awb_orders
in_transit_now     = awb_orders - delivered_to_date - rto_to_date - lost

if status == Settled:
    rto_orders         = awb_orders - delivered_to_date - lost      # still in transit counts as RTO
    in_transit_orders  = 0
else:  # Predicted
    p                  = predicted_rto_pct(seller, period)          # 5.4.3
    rto_orders         = min( max( round0(awb_orders * p), rto_to_date ),
                              awb_orders - lost - delivered_to_date )
    in_transit_orders  = in_transit_now

delivered_orders   = awb_orders - rto_orders - lost
rto_pct            = 0 if awb_orders == 0 else rto_orders / awb_orders
delivered_pct      = 0 if awb_orders == 0 else delivered_orders / awb_orders

gross_revenue      = round0(gross_value_awb)
total_sales        = round0(gross_value_awb * delivered_pct)   if Predicted
                   = round0(delivered_value_to_date)           if Settled
shipping_charge    = -round0(flat_shipping_fee * (awb_orders + awb_cancelled_before_pickup))
shipping_adjusted  =  round0(refunds_credited - extra_charges)
meta_spend         = -round0(meta_spend_ex_gst   * (1 + gst_rate))
google_spend       = -round0(google_spend_ex_gst * (1 + gst_rate))
marketing_spend    = meta_spend + google_spend               # plus any later channel
scalerbees_fees    = -round0(total_sales * fee_rate * (1 + gst_rate))
net_sum_a          = total_sales + shipping_charge + shipping_adjusted + marketing_spend + scalerbees_fees
product_cost_b     = -round0(cost_awb * delivered_pct + cost_lost)          if Predicted
                   = -round0(cost_delivered_to_date + cost_lost)            if Settled
net_profit         = net_sum_a + product_cost_b

share of sales (x) = 0 if total_sales == 0 else x / total_sales            # the % under each rupee row
```

`flat_shipping_fee` and `fee_rate` are the values in force on each order's created date; B24 says what happens when one changes inside a period. `delivered_pct` in the Predicted formulas is the unrounded ratio. The awaiting-AWB sub-row is `awaiting_awb` as counted. Lost orders are outside RTO %, so RTO % and Delivered % can add up to less than 100%.

#### 5.4.3 Predicted RTO % (placeholder until the owner's own logic arrives, Q29 and F06)

```text
settled  = the four newest settled weeks (W-3 to W-6) that have awb_orders > 0
rate(w)  = (awb_orders - delivered_to_date - lost) / awb_orders          # that week's settled RTO %
p        = default_rto_pct             if settled is empty
         = simple average of rate(w)   otherwise
```

It is a simple average of the weekly percentages, not total RTO over total shipped (F06). Keep it behind one function and save every result with its method and inputs (B12), so the owner's logic can replace it.

#### 5.4.4 Monthly view

Same rows, one column per calendar month, built from orders by created date and not by adding up weeks (P06). A month appears on the 1st of the next month.

- On or after the settle day (the 10th of the next month): the month is Settled. Use the Settled formulas: anything still in transit counts as RTO.
- Before the settle day: the month is Predicted. Split the month's shipped orders in two groups. Orders whose week is already settled use actual results, with in-transit counted as RTO. Orders whose week is not settled yet use the Predicted formulas with that week's predicted RTO %. Add the two groups, then round each row.
- Orders from a week that is still running use the same predicted RTO % (B26). A month can settle while its last weeks are still predicted in the weekly view (B25).
- A settled month is recalculated if an order is delivered later (Q32). The owner confirmed this reading of the month rule in F07.

#### 5.4.5 From the sources to a saved result

1. Find the start and end of the period in IST.
2. Take the Shopify orders created in the period (any order with an order ID; leave out test orders). This is Total Orders.
3. Look each order up in AiShyp by its reference ID. An order with a live AWB is AWB Generated; every other order is Cancelled.
4. Give each shipped order one state from section 5.2: in transit, delivered, RTO or lost.
5. Mark the week as predicted (W-1, W-2) or settled (W-3 and older). In a settled week, in-transit orders become RTO.
6. For a predicted week, take the predicted RTO % (average of W-3 to W-6, or 35%) and work out RTO and Delivered Orders from it.
7. Add up Gross Revenue (AWB generated orders) and Total Sales (delivered orders; scaled by Delivered / AWB Generated in a predicted week).
8. Add up the costs: flat fee x AWBs, ledger adjustments dated to these orders, ad spend for the period's dates x 1.18, Scalerbees fees, and product cost of delivered and lost orders.
9. Round each rupee row to whole rupees, then calculate Net Sum [A], Net Profit [A+B] and the percentages.
10. Save the result in pnl_weekly or pnl_monthly with the run time, the predicted flag and the in-transit count.

### 5.5 Rounding and number format

- **B01 Money.** Store source amounts in rupees with two decimals. Round only what is shown: each rupee row is rounded to whole rupees, half away from zero, from its unrounded total for the period.
- **B02 Sums.** Marketing Spend is the sum of its rounded channel rows. Net Sum [A] and Net Profit are sums of rounded rows, so the rows on screen always add up. Percentages are worked from the rounded rupee rows.
- **B15 Number format.** Whole rupees with Indian digit grouping, as in ₹4,63,611. Percentages to two decimals. Costs carry a minus sign.
- **B16 Marks.** An exclamation mark marks a predicted period, and its predicted figures are underlined. An asterisk marks Marketing Spend as including 18% GST.

## 6. Home page numbers

Three cards: Today, Yesterday, Last 7 days. Last 7 days is today and the six days before it (Q35).

| Figure | Definition |
|---|---|
| Ad spend, incl. GST | Ad platform spend for the card's dates x 1.18, rounded. Today's figure is the platform's running estimate. |
| Orders | Shopify orders created on those dates that Shopify has not marked cancelled (F05). |
| Gross revenue | Order value of the orders counted above. It runs higher than Total Sales in the P&L, which counts delivered orders only (Q34). |
| ROAS | Gross revenue / ad spend incl. GST, two decimals. |
| Cost per order | Ad spend incl. GST / orders, whole rupees. |
| Average order value | Gross revenue / orders, whole rupees. |

Rules:

- Today runs from midnight IST to the last refresh. The page shows the time of that refresh.
- An order counts unless Shopify marks it cancelled. The P&L rule (no AWB = cancelled) is not used here, because today's orders rarely have an AWB yet.
- All amounts include GST, the same as the P&L.
- Graphs: gross revenue against ad spend in ₹ on one graph, and orders per day on another, for the last 14 days, with a 7 / 14 / 30 day switch. Rupees and order counts sit on separate graphs so neither is squeezed onto the other's scale. Today's point is drawn dashed.
- The page also carries a card for the latest settled week and one for the newest predicted week, each linking to the P&L.
- A zero denominator shows 0.

## 7. History and export

- Every completed week since onboarding stays in the database (P14). The History page lists them in one table, newest first, and reads the saved weekly results.
- On screen the table shows: Week, Status, Orders, AWB, Delivered, RTO %, Total Sales, Shipping (Shipping Charge + Shipping Adjusted), Marketing\*, Fees, Product cost, Net profit with its %. A total row adds up the weeks shown; its RTO % is total RTO orders / total AWB orders.
- Export (P15): lifetime or a custom period, weekly or monthly rows, as CSV or Excel. One row per period, one column per P&L row.
- Suggested export columns: `period_type, period_start, period_end, status, predicted_rto_pct`, then `total_orders`, `cancelled_orders`, `awaiting_awb`, `awb_generated_orders`, `in_transit_orders`, `delivered_orders`, `rto_orders`, `lost_orders`, `rto_pct`, `delivered_pct`, `gross_revenue`, `total_sales`, `shipping_charge`, `shipping_adjusted`, `marketing_spend`, `meta_spend`, `google_spend`, `scalerbees_fees`, `net_sum_a`, `product_cost_b`, `net_profit`, `net_profit_pct`.
- Every export is written to the audit log (A4).

## 8. Master panel numbers

One row per seller for a chosen period. The default period is the latest settled week. Weekly and monthly are both offered.

| Column | Definition |
|---|---|
| Seller | Name and seller ID. Opens that seller's panel in view-as. |
| Orders | Total Orders (M01). |
| RTO % | M09. |
| Total Sales | M12. |
| Marketing\* | M15, with its % of Total Sales. |
| Scalerbees Fees | M17 shown as a positive amount: what Scalerbees earns from the seller. |
| Net profit | M20, with its % of Total Sales. A loss shows in red. |
| Data health | A short note per seller, from the list below. |
| Setup | A pencil that opens Seller setup for that seller. Shown to team admins. |

The total row adds up every seller. Its RTO % is total RTO orders / total AWB orders, and its percentages are worked on the totals. Four tiles sit above the table: sellers live, total sales, sellers' net profit, Scalerbees fees. A predicted period is marked the same way as on the P&L. An Add seller button beside the search box opens an empty Seller setup.

| Data-health note (suggested) | Shows when |
|---|---|
| Up to date | The last run of every source succeeded and is less than 13 hours old. |
| Sync failed | The last run of a source failed. Name the source and the time. |
| Shopify not connected | The stored client ID and secret no longer return a token, or a permission is missing (B20). |
| Products missing cost | One or more items sold in the period had no cost in Shopify. Show the count. |
| Ledger missing | No AiShyp ledger lines cover the period, so Shipping Adjusted shows ₹0 (O3). |
| Unmapped AiShyp status | A status value arrived that is not in the status table. |
| Meta token expiring | The stored Meta access token expires within 7 days. |

## 9. Seller setup

A team admin fills this in when a seller is onboarded, and changes it later when needed. It holds every seller-level field (F01). Sections 1 to 3 follow two tabs of Shopdeck's onboarding form, which the owner shared as a reference, trimmed by the owner's answers N01 to N06; Shopdeck's other four tabs are not needed. Section 4 is an extra section the owner asked for: shipping rates and commissions, set at onboarding and changed later. Sections 5 and 6 are what the panel itself needs.

| Section | Field | Needed | Format | Notes | On Shopdeck's form |
|---|---|---|---|---|---|
| 1. Basic details | Display name | Yes | Text | Shown in the top bar, on the Master panel and in exports. | Yes |
| 1. Basic details | Seller ID | Made by the panel | SB- and eight characters, as in SB-7K4M-2QXP | The login name. Made when the seller is created and never changed (N05, B19). | No |
| 1. Basic details | First name | Yes | Text | Main contact at the seller. | Yes |
| 1. Basic details | Last name | No | Text |   | Yes |
| 1. Basic details | E-mail | Yes | E-mail address | Contact address. | Yes |
| 1. Basic details | Contact number | Yes | +91 and 10 digits |   | Yes |
| 1. Basic details | WhatsApp number | No | +91 and 10 digits |   | Yes |
| 1. Basic details | Additional login number | No | +91 and 10 digits | Stored as a second contact number. It signs no one in; the team uses view-as (N03, N09). | Yes |
| 1. Basic details | Custom domain | No | Web address | The store's public address (N03). | Yes |
| 1. Basic details | Description | No | Text |   | Yes |
| 1. Basic details | Payment modes | No | Tick boxes: Online, COD, Partial COD | For reference (N03). | Yes |
| 1. Basic details | Profile picture | No | Image | Shown beside the seller's name. | Yes |
| 2. Billing and GST | GST number | Yes | 15 characters |   | Yes |
| 2. Billing and GST | Company name | Yes | Text |   | Yes |
| 2. Billing and GST | Billing address | Yes | Text |   | Yes |
| 2. Billing and GST | Pincode | Yes | 6 digits |   | Yes |
| 2. Billing and GST | Town or city, and state | Yes | Text |   | Yes |
| 3. Marketing ad accounts | Facebook ad account ID | Yes, at least one | Digits. Add more with a plus button | One line per ad account; a seller can have several (Q04). Every account is seller paid (N01). | Yes |
| 3. Marketing ad accounts | Check access | Button | Per ad account | Tests that our Meta token can read the account. Shows Can read or No access, with the time of the check (N02). | Yes, as Get Access |
| 3. Marketing ad accounts | Currency and time zone | Read from Meta |   | Shown after a check, and flagged when they are not rupees and IST (Q18). | No |
| 3. Marketing ad accounts | Google ad account ID | Later | Digits | Google Ads comes later (Q21). The field is there, unused. | Yes |
| 4. Rates and commissions | Flat shipping fee per AWB | Yes | Rupees, with the date it starts from | The rate charged to the seller (Q14, Q17). ₹90 in the sample. | No |
| 4. Rates and commissions | Scalerbees commission, before GST | Yes | Percentage, with the date it starts from | 3% in the sample; GST is added on top (Q22, Q23). | No |
| 4. Rates and commissions | GST rate | Shown, not typed | 18% for every seller | One value for all sellers (N08). | No |
| 4. Rates and commissions | Rate history | Shown, not typed | List | Every value with its dates and who set it. | No |
| 5. Login | Password | Yes | Set by a team admin | Stored hashed. A team admin sets a new one when the seller loses it (A2). | No |
| 5. Login | Sign-in allowed | Yes | On or off | Off stops the seller from signing in without deleting anything. | No |
| 5. Login | Login status | Shown, not typed | Active, locked or switched off | A locked login opens again after 15 minutes, or when an admin unlocks it. | No |
| 6. Store and shipping | Shopify store | Yes | name.myshopify.com | One store per seller (Q04). | No |
| 6. Store and shipping | Shopify connection | Yes | Pick one: App client ID and secret, or Existing app token | Set up by our team (N10). The steps are below. | No |
| 6. Store and shipping | Shopify app client ID | Yes, for the first kind | Text | From the app's Settings page in Shopify's developer dashboard. | No |
| 6. Store and shipping | Shopify app client secret | Yes, for the first kind | Typed once, then hidden | Stored encrypted and never shown again. To change it, replace it (B13). | No |
| 6. Store and shipping | Existing app token | Only for the second kind | Typed once, then hidden | For a store that already has a custom app made in its admin before 1 Jan 2026. Stored encrypted. | No |
| 6. Store and shipping | Check connection | Button |   | Asks Shopify for a token and reads the shop's name. Shows Connected, the permissions granted and any that are missing. | No |
| 6. Store and shipping | AiShyp customer code | Yes | Text | One AiShyp account per seller (Q04, A11). | No |
| 6. Store and shipping | Went live on | Yes | Date | History starts here. Orders are pulled from the day the store was created (Q43). | No |
| 6. Store and shipping | Refresh now | Button |   | A full refresh for this seller, at most once every 15 minutes. | No |

- Only team admins open Seller setup. A seller never sees it.
- It opens from the Master panel, through Add seller or the pencil on a seller's row, and from the view-as strip (N09).
- Rates and commissions are set at onboarding and can change later. A new value is saved with the date it starts from; orders created before that date keep the old value (B10).
- Saving a connected store together with an AiShyp customer code starts the first data pull for that seller.
- Every change is written to the audit log with who made it and when (A4).
- Left out, as the owner said: Shopdeck's Marketplace Details, Seller Onboarding Stat, Seller WhatsApp Details and Spend Settings tabs; and, from the two tabs the owner shared, Type of seller, Web prefix, the RazorPay link, PAN, KYC documents, the billing contact fields, the paid-by choice and Settlement cycle days.
- Seller setup data follows rule B18, and stored secrets follow B13.

### 9.1 Connecting a seller's Shopify store (done by our team, N10)

1. Get into the seller's Shopify with a staff login that has the App developer role, or sit with the store owner. A collaborator login cannot open Shopify's developer dashboard.
2. In the seller's developer dashboard (dev.shopify.com/dashboard), create an app. On its version, pick the permissions read_orders, read_all_orders, read_products and read_inventory, and release the version. In the app's Settings, under Access requests, also ask for Protected customer data access with the address field: Shopify grants it to a custom app at once, and without it the pincode, city and state come back hidden.
3. Install the app on the seller's store.
4. Copy the Client ID and Client secret from the app's Settings page into Seller setup, then press Check connection.
5. From then on the panel asks Shopify for an access token when it needs one. A token lasts 24 hours (S13, B20).

This works because the app and the store sit in the same Shopify organisation. An app owned by Scalerbees' own Shopify organisation would need an install link, a sign-in step on our server and, by Shopify's rule of 20 Nov 2026, a fixed list of server addresses registered with Shopify. That route is left for later.

### 9.2 States the form must show

| Where | State | Shown as |
|---|---|---|
| Ad account | Can read | Green dot. Currency, time zone and the time of the check beside it. |
| Ad account | Not checked yet | Gold dot. Shown for an account added since the last check. |
| Ad account | No access | Red dot, with a line saying to give access in Meta's business settings and check again. |
| Ad account | Currency or time zone differs | Gold dot, naming what differs from rupees and IST (Q18). |
| Rate | In force | Green dot in the rate history. The value shows large on its tile with the date it started. |
| Rate | Scheduled | Gold dot and a tinted row in the rate history; a Next chip on the tile. |
| Login | Active, locked or switched off | A chip, with the time of the last sign-in. A locked login has an Unlock button. |
| Shopify | Connected | Green dot, the time of the check, and a tick beside each permission granted. |
| Shopify | Not connected or failed | Red dot with Shopify's reason in plain words, and any missing permission named. |
| Section list | Needs a look | A gold dot beside the section's name in place of the tick. |

## 10. Data sources

Status tells how far each row was checked against the source's own documentation. Rows not available from a source are open items (section 16).

### Shopify

| # | What we need | Used for | Where it comes from | Field or parameter | Notes | Status |
|---|---|---|---|---|---|---|
| S01 | List of orders for a date range | All order rows | GraphQL Admin API, orders query | query filter on created_at (from and to), with paging | Version 2026-10 is the latest listed. Needs the read_orders permission. Orders older than 60 days need read_all_orders, which Shopify has to approve. | Checked in Shopify docs |
| S02 | Order identity | Linking to AiShyp | Order | id, legacyResourceId, name | name is the number sellers see, such as #1001. | Checked in Shopify docs |
| S03 | Order created time | Period of the order | Order | createdAt | Convert to IST before assigning a week or month. | Checked in Shopify docs |
| S04 | Cancellation | Cancelled Orders | Order | cancelledAt, cancelReason | Empty when the order is not cancelled. | Checked in Shopify docs |
| S05 | Test flag | Leaving out test orders | Order | test |   | Checked in Shopify docs |
| S06 | Order value | Gross Revenue, Total Sales | Order | totalPriceSet | The final amount the customer pays: after discounts, with shipping charged to the customer and tax (Q11). Returns are not modelled (Q10), so the total before returns is used. Also store currentTotalPriceSet, totalTaxSet, totalShippingPriceSet, totalDiscountsSet and totalRefundedSet for later. | Checked in Shopify docs |
| S07 | Payment type, COD or prepaid | RTO prediction later | Order | paymentGatewayNames, displayFinancialStatus | AiShyp may also hold this. | Checked in Shopify docs |
| S08 | Items and quantities | Product Cost | Order, lineItems | quantity and variant of each item | Per item: quantity, sku, title, originalUnitPriceSet, discountedUnitPriceAfterAllDiscountsSet, and variant.inventoryItem.unitCost. | Checked in Shopify docs, 23 Dec 2026 |
| S09 | Product cost | Product Cost | InventoryItem, reached through the item's variant | unitCost | This is "Cost per item" in Shopify admin. Needs read_products or read_inventory. Only the current cost is stored, with no history (Q25). | Checked in Shopify docs |
| S10 | Refunds and returns | Stored for later; not used in the P&L | Order | refunds, totalRefundedSet, returnStatus | Out of scope for now (Q10). | Checked in Shopify docs |
| S11 | Delivery pincode, city and state | Future views (RTO by area) | Order | shippingAddress | zip, city and province. Store pincode, city and state only. | Checked in Shopify docs, 23 Dec 2026 |
| S12 | Where the order came from | Meta and Google split later | Order | customerJourneySummary, sourceName | Needed for the channel split planned for later. | Checked in Shopify docs |
| S13 | Access token for a seller's store | Every Shopify call | Token request, for an app made in the seller's own Shopify organisation | POST https://{store}.myshopify.com/admin/oauth/access_token with grant_type=client_credentials, client_id and client_secret. Answer: access_token, scope, expires_in | The token lasts 24 hours (expires_in 86399), so the panel asks for a new one when the saved one is close to expiry. It works only when the app and the store are in the same Shopify organisation; otherwise Shopify answers shop_not_permitted. Send the token in the X-Shopify-Access-Token header. Since 1 Jan 2026 a custom app can no longer be made inside the store admin; apps made there earlier keep working, and their token can be stored instead (N10). | Checked in Shopify docs, 23 Dec 2026 |

How a store is connected is in section 9.1. Token rules are in S13 and B20. Use the GraphQL Admin API; confirm the current stable version and each field path against Shopify's reference while writing the queries (O7).

### AiShyp

| # | What we need | Used for | Where it comes from | Field or parameter | Notes | Status |
|---|---|---|---|---|---|---|
| A00 | Access | Every AiShyp call | Production: https://backend.aishyp.com/ . Test: https://testbe.aishyp.com/ | Header x-api-key | From the API doc. | Seen in API doc |
| A01 | Shopify order reference on the AiShyp order | Linking to Shopify | POST /customer_api/order/create (request) | clientRefrenceNumber (spelt this way in the doc) | Described as the unique reference ID from the client system. To confirm that the AiShyp Shopify app fills it with the Shopify order. | Seen in API doc; to confirm |
| A02 | AWB number and AiShyp order ID | AWB Generated Orders | POST /customer_api/order/cancel and /create_pickup (requests) | awbNumber, orderUUID, docketNumber | No endpoint lists orders by date (F02). Start from Shopify orders and look each one up by reference ID. | Seen in API doc |
| A03 | Shipment status | In-Transit, Delivered, RTO, Lost | POST /customer_api/order/track | awbs, ref_ids or lrnum in the request | The doc shows no sample response, so status values and field names are unknown until a live call. Map them as section 5.2 describes. | Seen in API doc; response unknown |
| A04 | Full detail of one order | Checks; fields not in tracking | POST /customer_api/order/get_order_by_uuid | uuid | No sample response in the doc. | Seen in API doc; response unknown |
| A05 | AWB cancelled | Cancelled Orders, Shipping Adjusted | POST /customer_api/order/cancel | awbNumber, orderUUID; response isSuccess | Whether tracking also reports a cancelled AWB is to confirm. | Seen in API doc |
| A06 | Payment mode and COD amount | RTO prediction later | Order create request | paymentMode (prepaid or cod), codAmount | Shopify holds this too. | Seen in API doc |
| A07 | Weight and box size | Checking weight-difference charges | Order create request | weightDetails (weightKg, lengthCm, breadthCm, heightCm), totalShipmentWeight |   | Seen in API doc |
| A08 | Courier and service | Reference | POST /customer_api/order/assign_courier | lsp, shippingService, shippingServiceCategory |   | Seen in API doc |
| A09 | Fee per AWB | Shipping Charge | Flat fee per seller |   | The API has a rate-quote endpoint (/customer_api/rates) but no record of what was charged. We keep the flat fee ourselves (F01). | Not in the API |
| A10 | Wallet ledger: refunds, weight differences, compensation | Shipping Adjusted |   |   | Not in the documented API. Needs a feed from AiShyp or a CSV upload of the wallet statement (F02). | Not in the API |
| A11 | Seller identifier in AiShyp | Per-seller data | Warehouse and order requests | customer_code |   | Seen in API doc |

The ten requests in the AiShyp API doc ("Tenant Customer API"), all POST. No response samples are saved in the doc.

```text
/customer_api/warehouse/create
/customer_api/warehouse/get_my_warehouses     body: customer_code
/customer_api/order/create                    body: shipments[] (orderDate, name, phone, address, pinCode, city, state,
                                                    paymentMode prepaid|cod, clientRefrenceNumber, codAmount, riskType, isSelfDrop,
                                                    docketNumber, weightDetails[], contentDetails[], orderInvoices[], totalShipmentWeight),
                                                    pickupLocation {customer_code, warehouseId, ...}, shippingServiceCategory, source
/customer_api/order/assign_courier            body: uuids[], lsp, lspBookingCode, shippingService, shippingServiceCategory
/customer_api/order/cancel                    body: awbNumber, orderUUID      answer: [{isSuccess, awbNumber}]
/customer_api/order/get_order_by_uuid/?uuid=  
/customer_api/order/create_pickup             body: pickupDate, pickupTime, docketNumber
/customer_api/order/packaging_label           body: wbns[] (docketNumber, pdf_size)
/customer_api/rates                           rate quote
/customer_api/order/track                     body: awbs, ref_ids or lrnum
```

The panel uses only `track` and `get_order_by_uuid`. It must never call the requests that create, assign, cancel, book a pickup or print a label (B17).

### Meta

| # | What we need | Used for | Where it comes from | Field or parameter | Notes | Status |
|---|---|---|---|---|---|---|
| FB01 | Daily ad spend | Marketing Spend, Daily snapshot | Marketing API: GET act_{ad account id}/insights | fields=spend,account_currency; level=account; time_increment=1; time_range with since and until | spend comes back as text and is Meta's estimate. Meta's reference does not say whether it includes tax; per the owner's brief it does not, so 18% is added. Data goes back 37 months at most. Marketing API v27.0, released 4 Nov 2026, is the latest found. | Checked in Meta docs |
| FB02 | Spend for today, yesterday and the last 7 days | Daily snapshot | Same call | date_preset=today, yesterday or last_7d | Meta also offers last_week_mon_sun, which matches our week. | Checked in Meta docs |
| FB03 | Ad account currency and time zone | Onboarding check (Q18) | Insights and ad account settings | account_currency; the account's time zone | Days follow the ad account's time zone. Store each account's currency and time zone and check them against INR and IST at onboarding. The ad account fields are currency and timezone_name. | Checked in Meta docs, 23 Dec 2026 |
| FB04 | Permission to read spend | Every Meta call | Access token | ads_read | Meta's Insights page lists the ads_read permission. Reading ad accounts that another business owns may need advanced access. | Checked in Meta docs |

### Google Ads (later)

| # | What we need | Used for | Where it comes from | Field or parameter | Notes | Status |
|---|---|---|---|---|---|---|
| G01 | Daily ad cost | Marketing Spend, later | Google Ads API query on the customer resource | segments.date, metrics.cost_micros | cost_micros / 1,000,000 gives the amount in the account's currency. Same rule as Meta: cost x 1.18 (Q21). | Later |

### Our own settings and database

| # | What we need | Used for | Where it comes from | Field or parameter | Notes | Status |
|---|---|---|---|---|---|---|
| C01 | Fee rate per seller, with a start date | Scalerbees Fees | Seller setup |   | Q23 | To set up |
| C02 | GST rate | Marketing Spend, Scalerbees Fees | Seller setup |   | 18%. | From the owner's brief |
| C03 | Saved product cost for each order item | Product Cost | Captured when the order is first pulled |   | Q25 | To set up |
| C04 | Seller links: Shopify store and its app credentials, AiShyp account, ad accounts | Everything | Seller setup |   | Q04, N10 | To set up |
| C05 | Flat shipping fee per AWB, with a start date | Shipping Charge | Seller setup |   | Q14, F01 | To set up |

### Access the builder needs

| System | What is needed | Notes |
|---|---|---|
| Shopify | For each seller: the store's myshopify.com name, and the client ID and client secret of an app made in that seller's own Shopify and installed on the store, with read_orders, read_all_orders, read_products and read_inventory. A store that already has a custom app made in its admin before 1 Jan 2026 can give that app's access token instead. | Set up by our team (N10). Steps are in section 9.1. Token rules: S13. |
| AiShyp | The x-api-key for the production server and for the test server, and each seller's customer_code. | From the API doc (A00, A11). |
| Meta | An access token with the ads_read permission that can read every linked ad account, and each ad account ID. | Meta's Insights page lists ads_read. Reading ad accounts that another business owns may need advanced access (FB04). |
| Google Ads | Nothing yet. | Later (Q21). |
| Hosting | A database address, a secret for login sessions, and a key for encrypting stored secrets and tokens. | Render and Neon (B45). |

## 11. Database

Four layers. Raw keeps every response as received. Core holds the cleaned records. Derived holds calculated results that screens read. App holds logins, logs and exports.

### Raw

| Table | One row per | Main fields | Filled from |
|---|---|---|---|
| `raw_shopify_orders` | Order, each time it is pulled | seller, order ID, the full response, pulled at | Shopify |
| `raw_aishyp_tracking` | AWB, each time it is pulled | seller, AWB, the full response, pulled at | AiShyp tracking |
| `raw_aishyp_ledger` | Ledger line as received | seller, the full line, source (feed or upload), received at | AiShyp wallet |
| `raw_ad_insights` | Ad account and day, each time it is pulled | seller, platform, account, date, the full response, pulled at | Meta, Google later |

### Core

| Table | One row per | Main fields | Filled from |
|---|---|---|---|
| `sellers` | Seller | seller ID, display name, status, went live on, first and last name, e-mail, contact number, WhatsApp number, additional login number, custom domain, description, payment modes, profile picture, Shopify store, AiShyp customer code, time zone | Seller setup |
| `seller_billing` | Seller | GST number, company name, billing address, pincode, city, state | Seller setup |
| `seller_settings` | Seller and start date | flat shipping fee, commission rate, changed by; and for all sellers: GST rate, default RTO %, missing-cost % | Seller setup |
| `users` | Login | user ID, role (seller, team, admin), seller for a seller login, password hash, status (active, locked, switched off), last login | Seller setup |
| `ad_accounts` | Ad account | seller, platform, account ID, name, currency, time zone, access checked at, access result | Seller setup |
| `connections` | System, and seller where the key is per seller | system (Shopify, AiShyp, Meta), seller, kind (app client ID and secret, or existing token), client ID, secret or token (encrypted), permissions granted, current access token and its expiry (encrypted), last checked at, status | Seller setup |
| `orders` | Shopify order | seller, order ID, order name, created at, cancelled at, test flag, order value, discount, shipping charged, tax, payment mode, pincode, city, state, sales channel, UTM, tags | Shopify |
| `order_items` | Order line | order, variant, SKU, title, quantity, selling price, unit cost saved, cost source (Shopify or estimated) | Shopify |
| `variant_costs` | Variant and date | variant, unit cost, captured at | Shopify |
| `shipments` | AWB | order, AWB, AiShyp order UUID, courier, service, created at, cancelled at, status as received, P&L state, picked up at, delivered at, RTO at, weight | AiShyp |
| `shipment_events` | Status change | AWB, status, time, place | AiShyp tracking |
| `shipping_ledger` | Fee, refund or extra charge | seller, order or AWB, type (fee, refund, weight difference, compensation, other), amount, posted on | AiShyp wallet |
| `ad_spend_daily` | Seller, platform, account and day | spend excluding GST, currency; campaign-level rows if wanted | Meta, Google later |

### Derived

| Table | One row per | Main fields | Filled from |
|---|---|---|---|
| `order_facts` | Order | P&L state, order week, order month, order value, shipping charge, shipping adjustment, product cost, fee, predicted flag, cost-estimated flag | Calculated |
| `daily_metrics` | Seller and day | orders, cancelled, gross revenue, ad spend, AWBs, delivered, RTO, lost | Calculated |
| `pnl_weekly` | Seller, week and run | every P&L row, predicted flag, predicted RTO %, in-transit count, calculated at | Calculated |
| `pnl_monthly` | Seller, month and run | every P&L row, predicted flag, calculated at | Calculated |
| `rto_predictions` | Seller and week | predicted RTO %, method, inputs used | Calculated |

### App

| Table | One row per | Main fields | Filled from |
|---|---|---|---|
| `sync_runs` | Job run | job, seller, started, finished, status, rows, error | System |
| `audit_log` | Action | user, action (login, view-as, export, setting change), seller, made for the seller (yes or no), time, detail with old and new value | System |
| `exports` | Export | user, seller, period, format, file, created at | System |

Notes:

- Every screen reads from the Derived tables. No screen calls Shopify, AiShyp or the ad platforms directly.
- Raw responses are kept in full, so a new view can be built from history without calling the sources again.
- order_facts is the table to build new views from: it can be grouped by week, month, product, payment mode, pincode or state.
- Suggested: do not store customer names, phone numbers or street addresses. No view here needs them. Pincode, city and state are enough, with a hashed phone number if repeat-customer counts are wanted later.
- seller_billing is kept apart from sellers so that billing details can be limited to team admins (B18).
- connections holds every stored key. Its secret columns are encrypted with a key that lives outside the database (B13).

Added with the build plan (23 Dec 2026):

| Table | One row per | Main fields |
|---|---|---|
| `sessions` | Signed-in browser | hash of the cookie, user, seller open in view-as, keep signed in, expiry |
| `global_settings` | Setting and start date | GST rate, default RTO %, missing-cost %, predicted weeks, month settle day |
| `aishyp_status_map` | AiShyp status value | order state, final or not, who changed it (O1) |

- `seller_settings` holds one row per seller, rate and start date, because each rate has its own start date (section 9).
- The database enforces B05 itself: a query runs as a role that sees only the rows of the seller set for it.

Suggested conventions:

- Every table that belongs to a seller carries the seller's ID, and every query filters on it (B05).
- Match rows on the source's own ID so a pull can run twice safely (B08): Shopify order ID per seller; AWB per seller; ad account, platform and date.
- Raw tables are only ever added to. Core tables are updated in place. Derived tables can be rebuilt from Core at any time.
- `pnl_weekly` and `pnl_monthly` keep one row per run. The newest run for a period is the one shown; older runs stay for tracing (P16).
- Amounts as fixed-point decimals with two places, rates with six. Timestamps with time zone, stored in UTC. IST date, week start and month start saved on each order (B03).
- A table for the AiShyp status mapping (status value, P&L state) that team admins can edit (O1).

## 12. Refresh schedule

Times are IST.

| Job | When | What it does | Notes |
|---|---|---|---|
| Full refresh, morning | 08:00 every day | New and changed Shopify orders. Tracking for every shipment that is not final. Ledger lines. Ad spend for the last 7 days. Then recalculates order facts, daily metrics, and weekly and monthly P&L. | As the owner asked (Q42). |
| Full refresh, evening | 20:00 every day | Same as the morning run. | As the owner asked (Q42). |
| Light pull | Every hour, 09:00 to 23:00 | Today's Shopify orders and today's ad spend. Updates the home page numbers only. | Agreed (F09). The P&L covers finished weeks, so it changes only at the full refresh. |
| Week close | Monday 00:30 | Saves the finished week as W-1 and recalculates the predicted RTO % for W-1 and W-2. |   |
| Month close | 1st of the month, 00:30 | Adds the finished month to the monthly view, marked predicted. |   |
| Month settle | 10th of the month, 00:30 | Marks last month as settled. | Q32 |
| Product costs | 07:30 every day | Cost per item for every variant. Saves a new row when a cost changes. | Q25 |
| Backfill | Once, at onboarding | All orders since the store was created, and ad spend as far back as the platform allows (37 months on Meta). | Stores older than 60 days need Shopify's read_all_orders permission (Q43). |
| Manual refresh | Button for team admins | A full refresh for one seller. | Suggested limit: once every 15 minutes per seller. |

Every job writes a row to `sync_runs`. Every screen shows the time of the last successful refresh.

## 13. Settings

| Setting | Sample value | Kept | From |
|---|---|---|---|
| GST rate | 18% | One value for all sellers | Owner's brief, N08 |
| Scalerbees fee rate, before GST | 3% (3.54% with GST) | Per seller, with a start date | Q22, Q23, N08 |
| Flat shipping fee per AWB | ₹90 in the sample | Per seller, with a start date. Changed by hand at Seller setup when the rate changes | Q14, F01, N08 |
| Weeks shown as predicted | 2 (W-1 and W-2) | One value for all sellers | Q31 |
| RTO % when no settled week exists | 35% | One value for all sellers | Q29, N08 |
| Product cost when Shopify has none | 25% of the selling price | One value for all sellers | Q24, N08 |
| Day on which a month settles | 10th of the next month | One value for all sellers | Q32 |
| Week | Monday to Sunday | Fixed | Q28 |
| Time zone | Asia/Kolkata | Fixed | Q18 |

Section 9 lists everything else that Seller setup holds.

## 14. Build rules

| # | Rule | Detail | From |
|---|---|---|---|
| B01 | Money | Store source amounts in rupees with two decimals. Round only what is shown: each rupee row is rounded to whole rupees, half away from zero, from its unrounded total for the period. | Q39 |
| B02 | Sums | Marketing Spend is the sum of its rounded channel rows. Net Sum [A] and Net Profit are sums of rounded rows, so the rows on screen always add up. Percentages are worked from the rounded rupee rows. | Q39 |
| B03 | Time | Store timestamps in UTC. Cut days, weeks and months in IST. Save each order's IST date, its week start (Monday) and its month. | Q18, Q28 |
| B04 | Period of an order | An order belongs to the period it was created in. Later events and ledger lines are added back to that period. Ad spend belongs to the day it was spent. | Q16 |
| B05 | Seller isolation | Every query is limited to one seller on the server. A seller session can never read another seller's rows. View-as sets the seller for a team session and is written to the audit log. A change made for a seller is saved under the team member's own name. | A1, A3, A4, N09 |
| B06 | Screens read our database | Pages read only the Derived tables. No page calls Shopify, AiShyp or an ad platform. The only live calls a person can start are Check access and Check connection in Seller setup; both run on the server. | The owner's brief; N02, N10 |
| B07 | Raw first | Save every response in full before parsing it, so parsing can be run again from the raw copy. | The owner's brief |
| B08 | Safe re-runs | Any pull can run twice without creating duplicates. Rows are matched on the source's own ID: Shopify order ID, AWB, ad account and date. | Builder's rule |
| B09 | Product cost | Save the unit cost on each order item when the order is first pulled and never overwrite it. A missing cost is flagged and taken as 25% of the selling price. | Q24, Q25 |
| B10 | Settings by date | Fee rate and flat shipping fee are stored with a start date. An order uses the values in force on its created date. | Q23; the date rule is the builder's |
| B11 | Recalculation | Each refresh recalculates every period whose orders, shipments, ledger lines or ad spend changed, and always the six weeks on screen and the newest month. Each run is saved. | P16 |
| B12 | Prediction | One function returns the predicted RTO % for a seller and a week. Its result is saved with the method and the inputs used. | Q29 |
| B13 | Secrets | API keys, client secrets and tokens are stored encrypted and never sent to the browser or written to a log. A secret is typed in once and never shown again; to change it, it is replaced. Passwords are stored hashed. | A2, A6 |
| B14 | Customer data | Do not store customer names, phone numbers or street addresses. Keep pincode, city and state. | Suggested |
| B15 | Number format | Whole rupees with Indian digit grouping, as in ₹4,63,611. Percentages to two decimals. Costs carry a minus sign. | Q39 |
| B16 | Marks | An exclamation mark marks a predicted period, and its predicted figures are underlined. An asterisk marks Marketing Spend as including 18% GST. | Q20, Q31 |
| B17 | Read-only on the sources | The panel only reads from Shopify, AiShyp and the ad accounts. It never creates, changes or cancels an order, a shipment or an ad there. | Builder's rule |
| B18 | Seller setup data | Only team admins open or change Seller setup. A seller's own panel does not show it. PAN and KYC documents are not collected. Every change is written to the audit log with the old value, the new value and who made it. | N04, N09 |
| B19 | Seller ID | Made by the panel when a seller is created: SB- and eight characters drawn at random from 0 to 9 and A to Z without I, L, O and U, shown as SB-7K4M-2QXP. Unique, never changed, never reused. Login accepts it in any letter case, with or without the dashes. | N05 |
| B20 | Shopify access | Before a pull, use the saved access token if it has more than an hour left; otherwise ask Shopify for a new one with the seller's stored client ID and secret (S13). A failed request marks the connection as failed and raises a data-health note. | N10 |
| B21 | Where the P&L starts | Orders are pulled from the day the store was created (Q43). The P&L, History and exports start with the week and the month that hold the went-live date. Earlier periods are not calculated or shown. The first shipping fee and commission also cover the days of that week and month before the went-live date. | Plan, 23 Dec 2026 |
| B22 | Estimated refund | Until the ledger holds a line for an AWB cancelled before pickup, a refund equal to the flat fee charged for that AWB is counted in Shipping Adjusted and marked as estimated. The first real ledger line for that AWB replaces it (O3). | Plan, 23 Dec 2026 |
| B23 | The seller's price in Shipping Adjusted | The refund for an AWB cancelled before pickup is the full flat fee the seller was charged, whatever AiShyp refunded Scalerbees. Weight-difference charges, compensation and other ledger lines are passed on at the ledger amount. | Plan, 23 Dec 2026 |
| B24 | A rate that changes inside a period | Each AWB is charged the flat fee in force on its order's created date, and a delivered order pays the commission in force on its created date (B10). In a predicted period, predicted Total Sales is split between the rates by each rate's share of Gross Revenue. With one rate in force the formulas of 5.4.2 are unchanged. | Plan, 23 Dec 2026 |
| B25 | Months and weeks | A month settles on the 10th as P12 says, even while its last weeks still show as predicted in the weekly view. The monthly page carries a short note saying so. | Plan, 23 Dec 2026 |
| B26 | A month's orders from a week that is still running | In a predicted month they use the predicted RTO % of 5.4.3, as known on the day of the calculation. | Plan, 23 Dec 2026 |
| B27 | Base for a missing cost | 25% of the item's price after discounts, times quantity (B09). | Plan, 23 Dec 2026 |
| B28 | Raw copies and personal data | Customer names, phone numbers, e-mail and street addresses are not requested from Shopify, and are removed from AiShyp responses before they are saved. "In full" in B07 means everything else (B14). | Plan, 23 Dec 2026 |
| B29 | Raw copies and re-runs | A raw row is saved only when the response differs from the newest saved one for the same order, AWB or account and day. `sync_runs` still records every run (B07, B08). | Plan, 23 Dec 2026 |
| B30 | Shopify pulls | The backfill reads orders by created date. Every refresh reads orders by updated date, so later cancellations and edits are caught (S01). | Plan, 23 Dec 2026 |
| B31 | AiShyp lookups | Each full refresh looks up shipments that are not final, and also orders that have no AWB yet, so new AWBs are found. How far back to look is set at M3, once the test server has been called. | Plan, 23 Dec 2026 |
| B32 | Close jobs | Week close and month close pull Shopify orders and ad spend first, then calculate. | Plan, 23 Dec 2026 |
| B33 | Cancelled in Shopify and in AiShyp | State 3 of section 5.2 is used, so the shipping fee and its refund are counted. | Plan, 23 Dec 2026 |
| B34 | AWB made, not yet picked up | Counts as In transit. | Plan, 23 Dec 2026 |
| B35 | A cancelled AWB and a new live one | The order counts once as shipped. Each AWB carries its own shipping fee (M13, O5). | Plan, 23 Dec 2026 |
| B36 | Up to date | The data-health note needs the last full refresh of every source to be under 13 hours old, and the last product-cost run under 25 hours old. | Plan, 23 Dec 2026 |
| B37 | Ledger missing | Shown as a quiet extra note. It does not count as a seller that needs a look (O3). | Plan, 23 Dec 2026 |
| B38 | Updated time | P&L and History show the time of the last full refresh. Home shows the time of the last light pull. | Plan, 23 Dec 2026 |
| B39 | Sessions | A seller who ticks Keep me signed in stays signed in for 30 days. Otherwise a session ends after 12 hours without activity (A5). Team sessions always end after 12 hours. | Plan, 23 Dec 2026 |
| B40 | Forgot password | Shows the line that the Scalerbees account manager can reset it. Nothing is sent (A2). | Plan, 23 Dec 2026 |
| B41 | Export format | History offers CSV or Excel (P15). | Plan, 23 Dec 2026 |
| B42 | Admin page | One plain page for team admins, built from the same parts: team logins, the AiShyp status table and the audit log. The settings kept as one value for all sellers (section 13) are changed by a command. | Plan, 23 Dec 2026 |
| B43 | Team sign-in | A team member signs in with an e-mail address and a password. | Plan, 23 Dec 2026 |
| B44 | Monthly test data | Section 15 has none. The worked December example in `docs/fixtures/monthly_example.json`, approved by the owner on 23 Dec 2026, is a test like section 15. | Plan, 23 Dec 2026 |
| B45 | Hosting and the worker | Free services that need no payment card. The database is Neon in Singapore, on PostgreSQL 18. The app runs on Render's free plan in Singapore, chosen by the owner (O8). A timer in GitHub Actions starts the worker at the times of section 12. The worker runs the jobs that are due and stops, so the database can sleep, and a start that comes late or is missed is made up at the next one. Nothing in the code depends on one host. Move to paid when the database passes 800 MB or 80 compute-hours in a month, when slow first pages bother sellers, or when sellers rely on the panel daily (O8). | Plan, 23 Dec 2026; changed by the owner on 24 Dec 2026 |

## 15. Test data and checks

All numbers here are made up for testing. They come from the workbook, where every figure is a formula, and were also checked by separate arithmetic. The seller in the designs, Oakline Home (SB-7K4M-2QXP), uses these numbers. The same data is in `docs/fixtures/pnl_fixtures.json`.

As-of date: 23 Dec 2026. Settings: GST 18%, fee rate 3%, flat shipping fee ₹90, default RTO 35%, predicted weeks 2.

### 15.1 Weekly inputs

| Input | W-1 (14 Dec to 20 Dec) | W-2 (7 Dec to 13 Dec) | W-3 (30 Nov to 6 Dec) | W-4 (23 Nov to 29 Nov) | W-5 (16 Nov to 22 Nov) | W-6 (9 Nov to 15 Nov) |
|---|---|---|---|---|---|---|
| Status | Predicted | Predicted | Settled | Settled | Settled | Settled |
| `total_orders` | 212 | 187 | 164 | 231 | 142 | 128 |
| `awb_orders` | 194 | 174 | 153 | 214 | 133 | 120 |
| `awaiting_awb` | 3 | 0 | 0 | 0 | 0 | 0 |
| `awb_cancelled_before_pickup` | 1 | 2 | 0 | 1 | 0 | 1 |
| `delivered_to_date` | 71 | 104 | 106 | 139 | 97 | 89 |
| `rto_to_date` | 9 | 31 | 44 | 74 | 36 | 30 |
| `lost` | 0 | 0 | 0 | 1 | 0 | 1 |
| `gross_value_awb` | 206,030 | 183,570 | 160,650 | 205,440 | 141,645 | 129,600 |
| `delivered_value_to_date` | 75,970 | 110,240 | 112,360 | 132,050 | 104,275 | 96,565 |
| `cost_awb` | 82,410 | 73,430 | 64,260 | 92,020 | 56,660 | 51,840 |
| `cost_delivered_to_date` | 30,390 | 44,100 | 44,940 | 59,770 | 41,710 | 38,630 |
| `cost_lost` | 0 | 0 | 0 | 430 | 0 | 435 |
| `refunds_credited` | 90 | 180 | 0 | 490 | 0 | 510 |
| `extra_charges` | 0 | 120 | 260 | 340 | 95 | 150 |
| `meta_spend_ex_gst` | 39,800 | 34,200 | 30,500 | 52,000 | 24,600 | 21,900 |
| `google_spend_ex_gst` | 0 | 0 | 0 | 0 | 0 | 0 |
| Settled RTO % of the week | n/a | n/a | 30.72% | 34.58% | 27.07% | 25.00% |
| Predicted RTO % used | 29.3415% | 29.3415% | n/a | n/a | n/a | n/a |

### 15.2 Expected P&L

| Row | W-1 | W-2 | W-3 | W-4 | W-5 | W-6 |
|---|---|---|---|---|---|---|
| Total Orders | 212 | 187 | 164 | 231 | 142 | 128 |
| Cancelled Orders | 18 | 13 | 11 | 17 | 9 | 8 |
| of which awaiting AWB | 3 | 0 | 0 | 0 | 0 | 0 |
| AWB Generated Orders | 194 | 174 | 153 | 214 | 133 | 120 |
| In-Transit Orders | 114 | 39 | 0 | 0 | 0 | 0 |
| Delivered Orders | 137 | 123 | 106 | 139 | 97 | 89 |
| RTO Orders | 57 | 51 | 47 | 74 | 36 | 30 |
| Lost Orders | 0 | 0 | 0 | 1 | 0 | 1 |
| RTO % | 29.38% | 29.31% | 30.72% | 34.58% | 27.07% | 25.00% |
| Delivered % | 70.62% | 70.69% | 69.28% | 64.95% | 72.93% | 74.17% |
| Gross Revenue (shipped orders) | ₹2,06,030 | ₹1,83,570 | ₹1,60,650 | ₹2,05,440 | ₹1,41,645 | ₹1,29,600 |
| Total Sales (delivered orders) | ₹1,45,495 | ₹1,29,765 | ₹1,12,360 | ₹1,32,050 | ₹1,04,275 | ₹96,565 |
| Shipping Charge | −₹17,550 | −₹15,840 | −₹13,770 | −₹19,350 | −₹11,970 | −₹10,890 |
| % of total sales | −12.06% | −12.21% | −12.26% | −14.65% | −11.48% | −11.28% |
| Shipping Adjusted | ₹90 | ₹60 | −₹260 | ₹150 | −₹95 | ₹360 |
| % of total sales | 0.06% | 0.05% | −0.23% | 0.11% | −0.09% | 0.37% |
| Marketing Spend\* | −₹46,964 | −₹40,356 | −₹35,990 | −₹61,360 | −₹29,028 | −₹25,842 |
| % of total sales | −32.28% | −31.10% | −32.03% | −46.47% | −27.84% | −26.76% |
| Meta | −₹46,964 | −₹40,356 | −₹35,990 | −₹61,360 | −₹29,028 | −₹25,842 |
| Google | ₹0 | ₹0 | ₹0 | ₹0 | ₹0 | ₹0 |
| Scalerbees Fees | −₹5,151 | −₹4,594 | −₹3,978 | −₹4,675 | −₹3,691 | −₹3,418 |
| % of total sales | −3.54% | −3.54% | −3.54% | −3.54% | −3.54% | −3.54% |
| Net Sum [A] | ₹75,920 | ₹69,035 | ₹58,362 | ₹46,815 | ₹59,491 | ₹56,775 |
| % of total sales | 52.18% | 53.20% | 51.94% | 35.45% | 57.05% | 58.79% |
| Product Cost [B] | −₹58,197 | −₹51,907 | −₹44,940 | −₹60,200 | −₹41,710 | −₹39,065 |
| % of total sales | −40.00% | −40.00% | −40.00% | −45.59% | −40.00% | −40.45% |
| Net Profit [A+B] | ₹17,723 | ₹17,128 | ₹13,422 | −₹13,385 | ₹17,781 | ₹17,710 |
| % of total sales | 12.18% | 13.20% | 11.95% | −10.14% | 17.05% | 18.34% |

### 15.3 Daily table and expected home cards

| Date | Meta spend, excl. GST | Ad spend, incl. GST | Orders placed | Cancelled in Shopify | Orders, not cancelled | Gross revenue |
|---|---|---|---|---|---|---|
| 10 Dec | ₹4,800 | ₹5,664 | 26 | 2 | 24 | ₹25,320 |
| 11 Dec | ₹4,900 | ₹5,782 | 27 | 2 | 25 | ₹26,450 |
| 12 Dec | ₹5,200 | ₹6,136 | 30 | 2 | 28 | ₹29,456 |
| 13 Dec | ₹5,100 | ₹6,018 | 29 | 2 | 27 | ₹28,539 |
| 14 Dec | ₹5,400 | ₹6,372 | 27 | 2 | 25 | ₹26,500 |
| 15 Dec | ₹5,600 | ₹6,608 | 29 | 2 | 27 | ₹28,728 |
| 16 Dec | ₹5,800 | ₹6,844 | 31 | 3 | 28 | ₹29,624 |
| 17 Dec | ₹5,500 | ₹6,490 | 28 | 2 | 26 | ₹27,716 |
| 18 Dec | ₹5,700 | ₹6,726 | 30 | 2 | 28 | ₹29,708 |
| 19 Dec | ₹6,000 | ₹7,080 | 34 | 2 | 32 | ₹34,016 |
| 20 Dec | ₹5,800 | ₹6,844 | 33 | 2 | 31 | ₹32,918 |
| 21 Dec | ₹5,900 | ₹6,962 | 30 | 1 | 29 | ₹30,856 |
| 22 Dec | ₹6,100 | ₹7,198 | 32 | 2 | 30 | ₹31,770 |
| 23 Dec | ₹3,700 | ₹4,366 | 19 | 0 | 19 | ₹20,159 |

The last row is today, a part day.

| Card | From | To | Ad spend, incl. GST | Orders | Gross revenue | ROAS | Cost per order | Avg. order value |
|---|---|---|---|---|---|---|---|---|
| Today | 2026-12-23 | 2026-12-23 | ₹4,366 | 19 | ₹20,159 | 4.62 | ₹230 | ₹1,061 |
| Yesterday | 2026-12-22 | 2026-12-22 | ₹7,198 | 30 | ₹31,770 | 4.41 | ₹240 | ₹1,059 |
| Last 7 days | 2026-12-17 | 2026-12-23 | ₹45,666 | 195 | ₹2,07,143 | 4.54 | ₹234 | ₹1,062 |

### 15.4 Worked example from the owner's brief

| Input | Value |
|---|---|
| Total orders | 100 |
| Cancelled orders | 10 |
| Share of shipped orders delivered | 50% |
| Average order value (₹) | ₹1,000 |
| Meta ad spend, excluding GST (₹) | ₹10,000 |
| GST rate | 18% |
| Flat shipping fee per AWB (₹) | ₹100 |
| Shipping adjustments, net (₹) | ₹0 |
| Scalerbees fee rate, before GST | 3% |
| Product cost per delivered order (₹) | ₹450 |

| P&L row | Result | % of Total Sales | How |
|---|---|---|---|
| Total Orders | 100 |   | From the inputs. |
| Cancelled Orders | 10 |   | From the inputs. |
| AWB Generated Orders | 90 |   | Total Orders - Cancelled Orders: 100 - 10. |
| Delivered Orders | 45 |   | AWB Generated Orders x share delivered: 90 x 50%. |
| RTO Orders | 45 |   | AWB Generated Orders - Delivered Orders. |
| RTO % | 50.00% |   | RTO Orders / AWB Generated Orders. |
| Gross Revenue (shipped orders) | ₹90,000 |   | AWB Generated Orders x average order value: 90 x ₹1,000. |
| Total Sales (delivered orders) | ₹45,000 | 100.00% | Delivered Orders x average order value: 45 x ₹1,000. This is the 100% base. |
| Shipping Charge | −₹9,000 | −20.00% | Flat fee on all 90 AWBs, including the 45 that came back: 90 x ₹100. |
| Shipping Adjusted | ₹0 | 0.00% | Refunds less extra charges. Zero here. |
| Marketing Spend\* | −₹11,800 | −26.22% | Ad spend with GST added: ₹10,000 x 1.18. |
| Scalerbees Fees | −₹1,593 | −3.54% | Total Sales x 3% x 1.18, which is 3.54% of Total Sales. |
| Net Sum [A] | ₹22,607 | 50.24% | Total Sales less shipping, marketing and fees. |
| Product Cost [B] | −₹20,250 | −45.00% | Delivered orders only: 45 x ₹450. |
| Net Profit [A+B] | ₹2,357 | 5.24% | Net Sum [A] + Product Cost [B]. |

### 15.5 Checks the build must pass

| # | Check | Expected |
|---|---|---|
| T1 | Worked example: Net Profit (₹) | 2,357 |
| T2 | Worked example: Net Profit as % of Total Sales | 5.24% |
| T3 | Sample week W-3, settled: Net Profit (₹) | 13,422 |
| T4 | Sample week W-1, predicted: RTO Orders | 57 |
| T5 | Sample week W-1, predicted: Net Profit (₹) | 17,723 |
| T6 | Total Orders = Cancelled + AWB Generated (W-1) | true |
| T7 | AWB Generated = Delivered + RTO + Lost (W-1 and W-3) | true |
| T8 | Settled week: RTO Orders = RTO so far + still in transit (W-3) | true |
| T9 | Net Profit = Total Sales + Shipping Charge + Shipping Adjusted + Marketing + Fees + Product Cost (W-3) | true |

Also required:

- The compute layer reproduces every cell of 15.2 from 15.1, and every card of 15.3, exactly.
- A seller session cannot read another seller's data through any page or request (B05).
- Running any pull twice leaves the database unchanged the second time (B08).

### 15.6 The same data as JSON

```json
{
 "as_of_date": "2026-12-23",
 "settings": {"gst_rate": 0.18, "fee_rate": 0.03, "predicted_weeks": 2, "default_rto_pct": 0.35, "flat_shipping_fee": 90, "missing_cost_pct": 0.25, "month_settle_day": 10, "week_starts_on": "Monday", "time_zone": "Asia/Kolkata"},
 "weeks": [
  {"label": "W-1", "weeks_back": 1, "week_start": "2026-12-14", "week_end": "2026-12-20", "status": "Predicted", "settled_rto_pct": null, "predicted_rto_pct": 0.293415,
   "inputs": {"total_orders": 212, "awb_orders": 194, "awaiting_awb": 3, "awb_cancelled_before_pickup": 1, "delivered_to_date": 71, "rto_to_date": 9, "lost": 0, "gross_value_awb": 206030, "delivered_value_to_date": 75970, "cost_awb": 82410, "cost_delivered_to_date": 30390, "cost_lost": 0, "refunds_credited": 90, "extra_charges": 0, "meta_spend_ex_gst": 39800, "google_spend_ex_gst": 0},
   "expected": {"total_orders": 212, "cancelled_orders": 18, "awaiting_awb": 3, "awb_generated_orders": 194, "in_transit_orders": 114, "delivered_orders": 137, "rto_orders": 57, "lost_orders": 0, "rto_pct": 0.293814, "delivered_pct": 0.706186, "gross_revenue": 206030, "total_sales": 145495, "shipping_charge": -17550, "shipping_charge_pct": -0.120623, "shipping_adjusted": 90, "shipping_adjusted_pct": 0.000619, "marketing_spend": -46964, "marketing_spend_pct": -0.322788, "meta_spend": -46964, "google_spend": 0, "scalerbees_fees": -5151, "scalerbees_fees_pct": -0.035403, "net_sum_a": 75920, "net_sum_a_pct": 0.521805, "product_cost_b": -58197, "product_cost_b_pct": -0.399993, "net_profit": 17723, "net_profit_pct": 0.121812}},
  {"label": "W-2", "weeks_back": 2, "week_start": "2026-12-07", "week_end": "2026-12-13", "status": "Predicted", "settled_rto_pct": null, "predicted_rto_pct": 0.293415,
   "inputs": {"total_orders": 187, "awb_orders": 174, "awaiting_awb": 0, "awb_cancelled_before_pickup": 2, "delivered_to_date": 104, "rto_to_date": 31, "lost": 0, "gross_value_awb": 183570, "delivered_value_to_date": 110240, "cost_awb": 73430, "cost_delivered_to_date": 44100, "cost_lost": 0, "refunds_credited": 180, "extra_charges": 120, "meta_spend_ex_gst": 34200, "google_spend_ex_gst": 0},
   "expected": {"total_orders": 187, "cancelled_orders": 13, "awaiting_awb": 0, "awb_generated_orders": 174, "in_transit_orders": 39, "delivered_orders": 123, "rto_orders": 51, "lost_orders": 0, "rto_pct": 0.293103, "delivered_pct": 0.706897, "gross_revenue": 183570, "total_sales": 129765, "shipping_charge": -15840, "shipping_charge_pct": -0.122067, "shipping_adjusted": 60, "shipping_adjusted_pct": 0.000462, "marketing_spend": -40356, "marketing_spend_pct": -0.310993, "meta_spend": -40356, "google_spend": 0, "scalerbees_fees": -4594, "scalerbees_fees_pct": -0.035402, "net_sum_a": 69035, "net_sum_a_pct": 0.532, "product_cost_b": -51907, "product_cost_b_pct": -0.400008, "net_profit": 17128, "net_profit_pct": 0.131992}},
  {"label": "W-3", "weeks_back": 3, "week_start": "2026-11-30", "week_end": "2026-12-06", "status": "Settled", "settled_rto_pct": 0.30719, "predicted_rto_pct": null,
   "inputs": {"total_orders": 164, "awb_orders": 153, "awaiting_awb": 0, "awb_cancelled_before_pickup": 0, "delivered_to_date": 106, "rto_to_date": 44, "lost": 0, "gross_value_awb": 160650, "delivered_value_to_date": 112360, "cost_awb": 64260, "cost_delivered_to_date": 44940, "cost_lost": 0, "refunds_credited": 0, "extra_charges": 260, "meta_spend_ex_gst": 30500, "google_spend_ex_gst": 0},
   "expected": {"total_orders": 164, "cancelled_orders": 11, "awaiting_awb": 0, "awb_generated_orders": 153, "in_transit_orders": 0, "delivered_orders": 106, "rto_orders": 47, "lost_orders": 0, "rto_pct": 0.30719, "delivered_pct": 0.69281, "gross_revenue": 160650, "total_sales": 112360, "shipping_charge": -13770, "shipping_charge_pct": -0.122553, "shipping_adjusted": -260, "shipping_adjusted_pct": -0.002314, "marketing_spend": -35990, "marketing_spend_pct": -0.32031, "meta_spend": -35990, "google_spend": 0, "scalerbees_fees": -3978, "scalerbees_fees_pct": -0.035404, "net_sum_a": 58362, "net_sum_a_pct": 0.51942, "product_cost_b": -44940, "product_cost_b_pct": -0.399964, "net_profit": 13422, "net_profit_pct": 0.119455}},
  {"label": "W-4", "weeks_back": 4, "week_start": "2026-11-23", "week_end": "2026-11-29", "status": "Settled", "settled_rto_pct": 0.345794, "predicted_rto_pct": null,
   "inputs": {"total_orders": 231, "awb_orders": 214, "awaiting_awb": 0, "awb_cancelled_before_pickup": 1, "delivered_to_date": 139, "rto_to_date": 74, "lost": 1, "gross_value_awb": 205440, "delivered_value_to_date": 132050, "cost_awb": 92020, "cost_delivered_to_date": 59770, "cost_lost": 430, "refunds_credited": 490, "extra_charges": 340, "meta_spend_ex_gst": 52000, "google_spend_ex_gst": 0},
   "expected": {"total_orders": 231, "cancelled_orders": 17, "awaiting_awb": 0, "awb_generated_orders": 214, "in_transit_orders": 0, "delivered_orders": 139, "rto_orders": 74, "lost_orders": 1, "rto_pct": 0.345794, "delivered_pct": 0.649533, "gross_revenue": 205440, "total_sales": 132050, "shipping_charge": -19350, "shipping_charge_pct": -0.146535, "shipping_adjusted": 150, "shipping_adjusted_pct": 0.001136, "marketing_spend": -61360, "marketing_spend_pct": -0.464672, "meta_spend": -61360, "google_spend": 0, "scalerbees_fees": -4675, "scalerbees_fees_pct": -0.035403, "net_sum_a": 46815, "net_sum_a_pct": 0.354525, "product_cost_b": -60200, "product_cost_b_pct": -0.455888, "net_profit": -13385, "net_profit_pct": -0.101363}},
  {"label": "W-5", "weeks_back": 5, "week_start": "2026-11-16", "week_end": "2026-11-22", "status": "Settled", "settled_rto_pct": 0.270677, "predicted_rto_pct": null,
   "inputs": {"total_orders": 142, "awb_orders": 133, "awaiting_awb": 0, "awb_cancelled_before_pickup": 0, "delivered_to_date": 97, "rto_to_date": 36, "lost": 0, "gross_value_awb": 141645, "delivered_value_to_date": 104275, "cost_awb": 56660, "cost_delivered_to_date": 41710, "cost_lost": 0, "refunds_credited": 0, "extra_charges": 95, "meta_spend_ex_gst": 24600, "google_spend_ex_gst": 0},
   "expected": {"total_orders": 142, "cancelled_orders": 9, "awaiting_awb": 0, "awb_generated_orders": 133, "in_transit_orders": 0, "delivered_orders": 97, "rto_orders": 36, "lost_orders": 0, "rto_pct": 0.270677, "delivered_pct": 0.729323, "gross_revenue": 141645, "total_sales": 104275, "shipping_charge": -11970, "shipping_charge_pct": -0.114793, "shipping_adjusted": -95, "shipping_adjusted_pct": -0.000911, "marketing_spend": -29028, "marketing_spend_pct": -0.278379, "meta_spend": -29028, "google_spend": 0, "scalerbees_fees": -3691, "scalerbees_fees_pct": -0.035397, "net_sum_a": 59491, "net_sum_a_pct": 0.57052, "product_cost_b": -41710, "product_cost_b_pct": -0.4, "net_profit": 17781, "net_profit_pct": 0.17052}},
  {"label": "W-6", "weeks_back": 6, "week_start": "2026-11-09", "week_end": "2026-11-15", "status": "Settled", "settled_rto_pct": 0.25, "predicted_rto_pct": null,
   "inputs": {"total_orders": 128, "awb_orders": 120, "awaiting_awb": 0, "awb_cancelled_before_pickup": 1, "delivered_to_date": 89, "rto_to_date": 30, "lost": 1, "gross_value_awb": 129600, "delivered_value_to_date": 96565, "cost_awb": 51840, "cost_delivered_to_date": 38630, "cost_lost": 435, "refunds_credited": 510, "extra_charges": 150, "meta_spend_ex_gst": 21900, "google_spend_ex_gst": 0},
   "expected": {"total_orders": 128, "cancelled_orders": 8, "awaiting_awb": 0, "awb_generated_orders": 120, "in_transit_orders": 0, "delivered_orders": 89, "rto_orders": 30, "lost_orders": 1, "rto_pct": 0.25, "delivered_pct": 0.741667, "gross_revenue": 129600, "total_sales": 96565, "shipping_charge": -10890, "shipping_charge_pct": -0.112774, "shipping_adjusted": 360, "shipping_adjusted_pct": 0.003728, "marketing_spend": -25842, "marketing_spend_pct": -0.267612, "meta_spend": -25842, "google_spend": 0, "scalerbees_fees": -3418, "scalerbees_fees_pct": -0.035396, "net_sum_a": 56775, "net_sum_a_pct": 0.587946, "product_cost_b": -39065, "product_cost_b_pct": -0.404546, "net_profit": 17710, "net_profit_pct": 0.1834}}
 ],
 "daily": [
  {"date": "2026-12-10", "meta_spend_ex_gst": 4800, "ad_spend_incl_gst": 5664, "orders_placed": 26, "cancelled_in_shopify": 2, "orders_not_cancelled": 24, "gross_revenue": 25320},
  {"date": "2026-12-11", "meta_spend_ex_gst": 4900, "ad_spend_incl_gst": 5782, "orders_placed": 27, "cancelled_in_shopify": 2, "orders_not_cancelled": 25, "gross_revenue": 26450},
  {"date": "2026-12-12", "meta_spend_ex_gst": 5200, "ad_spend_incl_gst": 6136, "orders_placed": 30, "cancelled_in_shopify": 2, "orders_not_cancelled": 28, "gross_revenue": 29456},
  {"date": "2026-12-13", "meta_spend_ex_gst": 5100, "ad_spend_incl_gst": 6018, "orders_placed": 29, "cancelled_in_shopify": 2, "orders_not_cancelled": 27, "gross_revenue": 28539},
  {"date": "2026-12-14", "meta_spend_ex_gst": 5400, "ad_spend_incl_gst": 6372, "orders_placed": 27, "cancelled_in_shopify": 2, "orders_not_cancelled": 25, "gross_revenue": 26500},
  {"date": "2026-12-15", "meta_spend_ex_gst": 5600, "ad_spend_incl_gst": 6608, "orders_placed": 29, "cancelled_in_shopify": 2, "orders_not_cancelled": 27, "gross_revenue": 28728},
  {"date": "2026-12-16", "meta_spend_ex_gst": 5800, "ad_spend_incl_gst": 6844, "orders_placed": 31, "cancelled_in_shopify": 3, "orders_not_cancelled": 28, "gross_revenue": 29624},
  {"date": "2026-12-17", "meta_spend_ex_gst": 5500, "ad_spend_incl_gst": 6490, "orders_placed": 28, "cancelled_in_shopify": 2, "orders_not_cancelled": 26, "gross_revenue": 27716},
  {"date": "2026-12-18", "meta_spend_ex_gst": 5700, "ad_spend_incl_gst": 6726, "orders_placed": 30, "cancelled_in_shopify": 2, "orders_not_cancelled": 28, "gross_revenue": 29708},
  {"date": "2026-12-19", "meta_spend_ex_gst": 6000, "ad_spend_incl_gst": 7080, "orders_placed": 34, "cancelled_in_shopify": 2, "orders_not_cancelled": 32, "gross_revenue": 34016},
  {"date": "2026-12-20", "meta_spend_ex_gst": 5800, "ad_spend_incl_gst": 6844, "orders_placed": 33, "cancelled_in_shopify": 2, "orders_not_cancelled": 31, "gross_revenue": 32918},
  {"date": "2026-12-21", "meta_spend_ex_gst": 5900, "ad_spend_incl_gst": 6962, "orders_placed": 30, "cancelled_in_shopify": 1, "orders_not_cancelled": 29, "gross_revenue": 30856},
  {"date": "2026-12-22", "meta_spend_ex_gst": 6100, "ad_spend_incl_gst": 7198, "orders_placed": 32, "cancelled_in_shopify": 2, "orders_not_cancelled": 30, "gross_revenue": 31770},
  {"date": "2026-12-23", "meta_spend_ex_gst": 3700, "ad_spend_incl_gst": 4366, "orders_placed": 19, "cancelled_in_shopify": 0, "orders_not_cancelled": 19, "gross_revenue": 20159}
 ],
 "home_cards_expected": {
  "today": {"from": "2026-12-23", "to": "2026-12-23", "ad_spend_incl_gst": 4366, "orders": 19, "gross_revenue": 20159, "roas": 4.62, "cost_per_order": 230, "avg_order_value": 1061},
  "yesterday": {"from": "2026-12-22", "to": "2026-12-22", "ad_spend_incl_gst": 7198, "orders": 30, "gross_revenue": 31770, "roas": 4.41, "cost_per_order": 240, "avg_order_value": 1059},
  "last_7_days": {"from": "2026-12-17", "to": "2026-12-23", "ad_spend_incl_gst": 45666, "orders": 195, "gross_revenue": 207143, "roas": 4.54, "cost_per_order": 234, "avg_order_value": 1062}
 },
 "worked_example": {
  "inputs": {"Total orders": 100, "Cancelled orders": 10, "Share of shipped orders delivered": 0.5, "Average order value (₹)": 1000, "Meta ad spend, excluding GST (₹)": 10000, "GST rate": 0.18, "Flat shipping fee per AWB (₹)": 100, "Shipping adjustments, net (₹)": 0, "Scalerbees fee rate, before GST": 0.03, "Product cost per delivered order (₹)": 450},
  "expected": {"Total Orders": 100, "Cancelled Orders": 10, "AWB Generated Orders": 90, "Delivered Orders": 45, "RTO Orders": 45, "RTO %": 0.5, "Gross Revenue (shipped orders)": 90000, "Total Sales (delivered orders)": 45000, "Shipping Charge": -9000, "Shipping Adjusted": 0, "Marketing Spend*": -11800, "Scalerbees Fees": -1593, "Net Sum [A]": 22607, "Product Cost [B]": -20250, "Net Profit [A+B]": 2357}
 }
}
```

## 16. Open items

Every question put to the owner is answered (Appendix A). O8 is closed; the other seven can only be closed while the panel is built. Do what the fifth column says meanwhile, and keep each one behind a setting or a single function.

| ID | Area | Item | What we know | What the build does meanwhile | Closes when |
|---|---|---|---|---|---|
| O1 | Data sources | AiShyp tracking response | The API doc shows requests only. With no sample response, status values and field names are unknown (Q01, A03). | Call the test server for a few real AWBs first and save the responses. Map each status value to a P&L state in a table, not in code. An unmapped status counts as In transit and raises a data-health note. | A live call is made and the status table is filled. |
| O2 | Data sources | Key that links AiShyp to Shopify | The doc has clientRefrenceNumber, described as the unique reference ID from the client system. It does not say whether that is the Shopify order name or the order ID (A01). | Check on live data. Store both Shopify identifiers on every order so either one works. | Confirmed on live orders. |
| O3 | Data sources | AiShyp wallet ledger | The API has no wallet or ledger endpoint (A10). The owner will ask AiShyp to add one (F02). | The ledger table and the Shipping Adjusted row are built. Until ledger lines arrive the row holds only the estimated refunds of B22, with a quiet data-health note (B37). Suggested stopgap, not yet agreed: team admins upload the wallet statement as CSV. | AiShyp adds the endpoint, or the owner agrees to the upload. |
| O4 | Orders | How a cancelled AWB shows up | The cancel endpoint answers isSuccess. Whether tracking also reports a cancelled AWB is unknown (A05). | Treat an AWB as cancelled when tracking or the order lookup says so, and confirm the signal on live data. | Confirmed on live orders. |
| O5 | Orders | More than one AWB per order | Not expected for now (Q08). | Shipments are stored one row per AWB. The P&L uses the newest AWB that is not cancelled and flags orders with more than one. | The owner decides how split parcels and re-shipments count. |
| O6 | Prediction | The owner's RTO prediction logic | The average of W-3 to W-6 stands in (Q29, F06). | Prediction is one replaceable function. Each prediction is saved with its method and inputs. | The owner shares the logic. |
| O7 | Data sources | Shopify field paths and app permissions | Item price and variant paths, the pincode field and the ad account time zone field were not checked field by field (S08, S11, FB03). How a store is connected is decided (N10, S13). Checked on 23 Dec 2026: Shopify's access-scopes page says an app made in a merchant's own organisation for its own stores needs no approval for read_all_orders. | Confirm against the current API reference while writing the queries. Connect the first store by the steps in section 9.1 and note anything Shopify asks for on the way. | Queries run against a real store. |
| O8 | Build | Hosting | Settled on 24 Dec 2026: Render's free plan in Singapore for the app, Neon in Singapore for the database, GitHub Actions for the timer. Google Cloud is out because it asks for a payment card. | Built (`render.yaml`, `.github/workflows/worker.yml`, `docs/RUNBOOK.md`). | None. |

## 17. Stack and build order

The owner chose Next.js with TypeScript, PostgreSQL and a worker process for the scheduled pulls (N07). The owner approved the other rows with the plan on 23 Dec 2026. Exact versions are pinned in `package.json`.

| Layer | Choice | Why |
|---|---|---|
| Runtime | Node.js 24 | A long-term support release that every library here accepts. |
| Pages and server | Next.js 16 with TypeScript 6, React 19 | The owner's choice (N07). One codebase for the screens and the server code. |
| Database | PostgreSQL 18 | The owner's choice (N07). Fits the table design; JSON columns hold the raw responses. |
| Scheduled jobs | A worker process in the same repository, started by a timer | The owner's choice of a worker (N07). The timer lets the free database sleep between runs (B45). |
| Schema changes | Drizzle migrations | Every change to a table is a plain SQL file, recorded and repeatable. |
| Login | Our own sessions table and a secure cookie; passwords hashed with argon2 | No third-party login is needed, and an admin can end a session at once. |
| Money | decimal.js | Exact decimal arithmetic for B01 and B02. |
| Input checks | Zod | Rejects malformed form entries and source responses with a clear reason. |
| Styling | Tailwind CSS with the colours and type in section 4.2 | Keeps the screens close to the designs. |
| Graphs | SVG drawn by hand | Only two graphs are needed. |
| Excel export | write-excel-file | Small and maintained. |
| Tests | Vitest and Playwright | The numbers in section 15 become the tests; Playwright opens the pages at desktop and phone width. |
| Hosting | Render and Neon, on their free plans, with a GitHub Actions timer | B45. |

| # | Milestone | What is built | Done when |
|---|---|---|---|
| M0 | Plan and setup | Hosting chosen, repository, CLAUDE.md, environment template, empty database. | The owner approves the plan. |
| M1 | Database | Every table in section 11, with migrations and a seed for the sample seller. | Migrations run on an empty database and the seed loads. |
| M2 | Calculation engine | Order states, period rules, prediction and every P&L row as plain functions, with tests. | Tests reproduce the expected P&L in 15.2 for all six weeks, the home cards in 15.3, the worked example in 15.4 and checks T1 to T9, to the rupee. |
| M3 | Data pulls | Shopify orders and costs with the token step (S13, B20), Meta spend, AiShyp tracking, and the ledger table ready for AiShyp's feed. Raw copies, run log, safe re-runs. | A real seller's last six weeks load, and the P&L agrees with a hand check of 20 orders. |
| M4 | Seller screens | Login, Home, P&L (weekly and monthly), History and export. | Screens match the designs and read only our database. |
| M5 | Team screens | Master panel with Add seller, view-as with its strip and seller switch, Seller setup with every section in section 9, Check access and Check connection, audit log, data-health notes. | A team login can open any seller. A seller login cannot open another seller. A change made for a seller shows in the audit log under the team member's name. |
| M6 | Schedule | Full refresh at 08:00 and 20:00, hourly light pull, week close, month close and settle, daily costs, backfill, manual refresh. | Jobs run on time for two days with no manual help. |
| M7 | Hardening | Access tests, login lockout, error handling, backups and a short runbook. | The checklist is signed off. |

## Appendix A. Decision log

The owner's answers, word for word, and how each was applied.

### A.1 Setup questions N01 to N10

N01 to N06 were answered in the sheet, N07 to N10 in chat, all on 23 Dec 2026.

| ID | Area | Question | Owner's answer | Applied as | Status |
|---|---|---|---|---|---|
| N01 | Seller setup | Marketing tab: each Facebook ad account has a choice that shows Seller Paid. What are the other choices, and should the choice change anything in the P&L? And what should Settlement Cycle Days do in your panel? | Leave settlement cycle and all sellers are seller paid, so no option in that currently | Settlement cycle days is not in the panel. There is no paid-by choice: every ad account is seller paid, and all ad spend counts as the seller's cost. | Applied |
| N02 | Seller setup | Get access on Meta assets: on Shopdeck this asks the seller's Meta business for access. In your panel, should the button send that request, or only check that Scalerbees can already read the ad account? | only check | A Check access button only. It tests that our Meta token can read each ad account and shows the result beside it. The panel never asks Meta for access. | Applied |
| N03 | Seller setup | Web Prefix, Custom domain, Payment Modes, Additional Login No and the RazorPay link look tied to Shopdeck's own storefront and payments. Which of them do you want in your panel? | Custom domain, Payment Modes, Additional Login No | Custom domain, Payment modes and Additional login number are kept as optional fields. Web prefix and the RazorPay link are not in the panel. | Applied |
| N04 | Seller setup | PAN and KYC documents are sensitive. Should the panel store them, or only the GST number, company name and billing address? | only the GST number, company name and billing address? | Only GST number, company name and billing address are stored. PAN, KYC documents and the separate billing contact fields are not in the panel. | Applied |
| N05 | Access | Seller ID: typed in by your team, or generated, as in SB-1042? | Generate it as a 10 character hex code (or anything better that you think) | Made by the panel. In place of ten hex characters it uses SB- and eight characters from a set with no look-alikes, as in SB-7K4M-2QXP: the same number of combinations, easier to read out and to type. It never changes (B19). | Applied |
| N06 | Seller setup | Type of Seller shows ECOMM. What other types are there, and should the type change anything in the P&L? | No other types | The Type of seller field is removed. | Applied |
| N07 | Build | Which tech stack should the kickoff prompt tell Claude Code to use for the seller panel? | Next.js + PostgreSQL | Next.js with TypeScript, PostgreSQL, and a worker process for the scheduled pulls. Hosting is still to choose (O8). | Applied |
| N08 | Seller setup | Besides the flat shipping fee and the Scalerbees commission, which other values do you want to set per seller in Rates and commissions? | Only those two | Flat shipping fee and commission are set per seller, each with a start date. GST rate, the RTO % used before history exists and the missing-cost % stay one value for all sellers. | Applied |
| N09 | Access | You kept Additional Login No from Shopdeck's form. What should it do in your panel, where sellers sign in with a seller ID and password? | Seller has a credential, and we can also login if we want to view as a seller and make any necessary changes on his behalf | One login per seller. Additional login number is stored as a second contact number and signs no one in. Team members keep their own logins and open a seller through view-as; there, team admins can open that seller's setup and change it for the seller. Each change is logged under the team member's name (A3, B05, B18). | Applied |
| N10 | Data sources | Who will set up the Shopify connection for each seller during onboarding? | Our team | A team admin connects each store at Seller setup. Shopify no longer lets an app be made inside the store admin, so the team makes an app in the seller's own Shopify, installs it on the store and types its client ID and secret into Seller setup. The panel asks Shopify for a fresh token as needed (S13, B20). A store that already has an older custom app can use that app's token. | Applied |

### A.2 Follow-ups F01 to F09

| ID | Area | Question | Owner's answer | Applied as | Status |
|---|---|---|---|---|---|
| F01 | Shipping | Is the flat shipping fee one number per seller, set at onboarding? Or does it change by weight slab or zone? Should Shipping Charge be our rate x AWBs, or be read from the AiShyp wallet? | at start it is a number, which may chnage later  which we can change manually duing onboarding of sellers.  So you have to create a intial onboarding fills for every seller which will hold all seller level data I'll share a ss in the next chat with claude of shopdeck on which data Shopdeck takes at time of onboarding | One flat fee per seller, typed in at Seller setup and changed by hand when needed, kept with a start date. Seller setup now holds every seller-level field; see section 9. | Applied |
| F02 | Data sources | The AiShyp API doc lists 10 endpoints: create and cancel order, assign courier, pickup, packing slip, rates, get one order by UUID, and tracking by AWB or reference ID. It has no order list, no wallet or ledger, and no sample responses. Can AiShyp provide a ledger feed (API or scheduled export) for refunds, weight differences and compensation? | Will ask AIShyp to add this as well, keep this open for now | Kept open. You will ask AiShyp for a ledger endpoint. The ledger table and the Shipping Adjusted row are built, and the row shows ₹0 with a data-health note until ledger lines arrive (O3). | Kept open |
| F03 | Orders | An order whose AWB was cancelled before pickup: OK to count it as Cancelled, show its fee in Shipping Charge and its refund in Shipping Adjusted, so the two cancel out? | Yes | Confirmed. The order counts as Cancelled, its fee shows in Shipping Charge and its refund in Shipping Adjusted. | Applied |
| F04 | Orders | Lost Orders: OK to count the product cost of a lost order as a cost, since the stock does not come back, with the courier's compensation arriving under Shipping Adjusted? | ok | Confirmed. The product cost of a lost order is counted. | Applied |
| F05 | Home page | Orders placed today rarely have an AWB yet. OK that on the home page an order is non-cancelled unless Shopify marks it cancelled, and the stricter rule (no AWB = cancelled) applies only in the P&L? | ok | Confirmed. On the home page an order counts unless Shopify marks it cancelled. | Applied |
| F06 | Prediction | Placeholder prediction: a simple average of the four weekly RTO % values (W-3 to W-6), skipping weeks with nothing shipped; never below the RTO already recorded for the week. OK until your logic arrives? | ok | Confirmed. A simple average of the four weekly percentages, until your own logic arrives. | Applied |
| F07 | Periods | Month rule as I read it: predicted from the 1st to the 9th of the next month, settled from the 10th. Until the 10th, orders from settled weeks use actual results and newer orders use the predicted RTO %. Right? | yes | Confirmed. A month is predicted to the 9th of the next month and settled from the 10th. | Applied |
| F08 | Access | I suggest your team does not log in with sellers' passwords. Each team member gets their own login and opens any seller's panel from the master panel (view-as). Passwords are stored hashed, so nobody can read them; an admin can reset them. OK? | ok | Confirmed. Team members have their own logins and open sellers through view-as. Passwords are stored hashed. | Applied |
| F09 | Refresh | Suggested schedule: the 8 AM and 8 PM full refresh you asked for, plus a light pull every hour from 9 AM to 11 PM for today's orders and ad spend. OK? | ok - but this si for home page only because the pnl is for previous weeks and not current dat | Confirmed for the home page only. The hourly pull updates today's orders and ad spend; the P&L changes at the 8 AM and 8 PM refresh. | Applied |

### A.3 Questions Q01 to Q44

| ID | Area | Question | Owner's answer | Applied as | Status |
|---|---|---|---|---|---|
| Q01 | Data sources | The AiShyp API link opened for me only as a title ("Aggregator Tenant API"); the list of endpoints did not load. Can you export the Postman collection as a JSON file and share it, or paste sample responses for: the order list, one order or shipment with its status, and the charges for an AWB? | Will do this while creating the pnl in claude code, so keep this open as of now | Kept open until the build. Update: the API page is now readable. It has 10 endpoints and no response samples; see section 10 and follow-up F02. | Open at build |
| Q02 | Data sources | Is Shopify the master list of orders, with AiShyp adding the shipping details? Does every Shopify order reach AiShyp, including ones cancelled before shipping? Which key links the two: the Shopify order ID or the order name (#1001)? | AI Shyp is the source of truth for non cancelled ordrers, and shopify for total orders | Total Orders come from Shopify. AWB Generated, Delivered, RTO and Lost come from AiShyp. Cancelled Orders = Total Orders - AWB Generated Orders. | Applied |
| Q03 | Data sources | Do sellers ever ship orders that are not in Shopify (WhatsApp or manual orders created directly in AiShyp), or ship Shopify orders through a courier outside AiShyp? | No, not as of now however the source of truth of delivered orders will be aishyp | No change. Delivered status is always read from AiShyp. | Applied |
| Q04 | Data sources | Does one brand always have one Shopify store, one AiShyp account and one Meta ad account? Can a brand have several ad accounts, or share an ad account with another brand? | yes brands can have multiple ad accounts, but 1 AIShyp and 1 shopify store | One Shopify store and one AiShyp account per seller; any number of ad accounts, added together in Marketing Spend. | Applied |
| Q05 | Orders | Which orders should be left out of Total Orders? Candidates: test orders, draft orders never completed, exchange or replacement orders with zero value, orders from channels other than the online store. | Only consider orders that have a valid order ID in shopify as total orders | Total Orders = Shopify orders that have an order ID. Drafts and abandoned checkouts never count. Test orders stay excluded. | Applied |
| Q06 | Orders | If an order is cancelled after its AWB was generated but before the courier picked it up, is it a Cancelled order or a shipped order? Is the delivery fee refunded in that case? | Delivery fee is first deducted then refunded, you will be able to see this data in the AI Shyp portal, sometimes there is extra charges added by the delivery partner in case of weight delta, so you can add 1 more field called shipping adjusted - where in in case of refunds it is +ve and in case of weight delta is is -ve | New row Shipping Adjusted: refunds are positive, extra charges such as weight difference are negative. An order whose AWB is cancelled before pickup counts as Cancelled. | Applied, see F03 |
| Q07 | Orders | Some orders may be neither cancelled nor given an AWB when the week ends (on hold, awaiting confirmation, out of stock). Should they be a row of their own? After how many days should they be treated as cancelled? | initally consider them as cancelled, as soon as AWB is added it flows accordingly in the field | Orders with no AWB count as Cancelled until an AWB is generated. A sub-row shows how many of them are only awaiting an AWB. | Applied |
| Q08 | Orders | Can one order have more than one AWB (split parcels, or a re-shipment after a failed delivery)? If yes, when does the order count as delivered? | no as of now, keep this also as open | Kept open. AWBs are stored in their own table, so more than one AWB per order can be supported later. | Kept open |
| Q09 | Orders | Shipments lost or damaged by the courier: should they count as RTO? Is the product cost a loss, or does courier compensation cover it? | count it as lost as of now, any refunds here should come under the above shipping adjusted row | New row Lost Orders, outside RTO %. Courier compensation arrives under Shipping Adjusted. Product cost of a lost order is counted. | Applied, see F04 |
| Q10 | Orders | Customer returns and refunds after delivery, including exchanges: how should they show? Options: ignore them, reduce Net Revenue by the refund, or add a separate Returns row. | leave this as of now, we do not want to have exchanges/returns as of now | Out of scope. A delivered order stays delivered at its original order value. Refund fields are still stored for later. | Applied |
| Q11 | Revenue | What exactly is "order value"? The Shopify order total includes item prices after discounts, any shipping or COD fee charged to the customer, and GST. Should revenue use that full total, or item value only? | final amount paid by customer, including discounts, charges if any etc | Order value = the final amount the customer pays: the Shopify order total after discounts, with any charges and GST. | Applied |
| Q12 | Revenue | The Shopdeck screen has what looks like a "P&L with GST / P&L without GST" switch (partly hidden in the screenshot). Do you want both views, or only with GST for now? | Only gst as of now | One view, with GST. | Applied |
| Q13 | Labels | Row names: keep "Net Revenue (delivered orders)" or use "Total Sales" as on Shopdeck? What should the service fee row be called (Shopdeck shows "Shopdeck Service Fees")? | Keep total sales, and for fees use "Scalerbees Fees" | Rows renamed to Total Sales and Scalerbees Fees. | Applied |
| Q14 | Shipping | What does the per-order shipping charge in AiShyp include? Forward freight only, or also RTO return freight, the COD handling fee, fuel surcharge and 18% GST? | We will have flat rates for every AWB number | Shipping Charge = flat fee x AWBs generated. The fee is a setting per seller. | Applied, see F01 |
| Q15 | Shipping | When a parcel comes back as RTO, is a separate return charge debited later? Roughly how much, compared with the forward charge? | No the charges are flat, every awb generated order will have 1 single charges irrespective of whether it is delivered or not | No RTO charge. Shipping Charge does not depend on delivery, so it is final as soon as the AWBs exist and is never predicted. | Applied |
| Q16 | Shipping | Late charges such as weight-dispute adjustments: should they go into the week the order was created, or the week the charge was posted? | it should go in the date of that order i.e. backfilled | Adjustments are dated to the order's own week and that week is recalculated. | Applied |
| Q17 | Shipping | Should the seller's P&L show the shipping rate you charge the seller, or your own cost from Delhivery? | The rate we charge the client | The rate charged to the seller. | Applied |
| Q18 | Marketing | Are all Meta ad accounts set to IST and INR? An account on another time zone or currency will not line up with IST days and rupee amounts. | YEs all will be in rupees | All amounts in rupees. Each ad account's time zone is stored and checked against IST at onboarding. | Applied |
| Q19 | Marketing | Should all spend in the brand's ad account count, including campaigns that are not for the store (lead forms, page likes, another website)? | Yes | All spend in every linked ad account counts. | Applied |
| Q20 | Marketing | Is spend always multiplied by 1.18, for every brand? | yes, give a \* stating this | Spend x 1.18 for every seller. The row reads Marketing Spend\* with a footnote. Predicted periods now carry an exclamation mark so the two marks do not clash. | Applied |
| Q21 | Marketing | When Google Ads is added, should it follow the same rule (cost x 1.18) and sit in the same Marketing Spend row? Are there other paid channels to add later (influencers, WhatsApp, marketplaces)? | Yes same as meta and there can be other charges as well later but it should come as a breakdown in marketing spend, we can figure this out later | Google and later channels sit inside Marketing Spend and show as a breakdown under the row. | Applied |
| Q22 | Service fee | Is the 3% charged on Net Revenue exactly as shown: the order total of delivered orders, including GST and any shipping fee the customer paid? | Yes for delivered orders it should be 3%+GST of the total amount paid by the customer | Scalerbees Fees = Total Sales x fee rate x 1.18. | Applied |
| Q23 | Service fee | Where is each brand's rate kept: in AiShyp or in our own settings? Are there slabs, a minimum monthly fee, or rate changes over time? | It is a fixed % that we will decide and be present per seller, we can have this as an open field that we can change while onboarding the client's dashboard | Fee rate is a setting per seller, typed in at onboarding and stored with a start date. | Applied |
| Q24 | Product cost | Is "Cost per item" filled in Shopify for every product and variant of every seller? When it is blank, should the P&L treat it as ₹0 and warn, or hold the P&L back until it is filled? | it is filled, in case of any misses flag it and consider 25% of the selling price | Missing cost: the item is flagged and its cost is taken as 25% of its selling price. | Applied |
| Q25 | Product cost | Shopify stores only the current cost of a product, not the cost on the day of the order. Should we save the cost when the order first comes in, or always use the latest cost? | Always use the latest cost, in case it is updated only change data in the upcoming orders, the old orders should use the old rates itself | Cost is saved on each order when it is first pulled. A later cost change applies to new orders only. | Applied |
| Q26 | Product cost | Do sellers enter cost including GST or excluding it? Should packaging, free gifts or inserts be part of product cost? | The rates will be inclusive of everything so just consider that as final rate | Cost is used as entered. | Applied |
| Q27 | Product cost | RTO orders carry no product cost because the stock comes back. Do you want an allowance for returned stock that is damaged or cannot be resold? | Consider it as 0 since product is coming back, since in case of any disputes the delivery partner will refund that and it will show in the adjusted shipping rates itself | RTO orders carry no product cost. Courier refunds show under Shipping Adjusted. | Applied |
| Q28 | Periods | Confirm the week runs Monday 00:00 to Sunday 23:59, IST. | yes | Monday to Sunday, IST. | Applied |
| Q29 | Prediction | Until your prediction logic is ready, what should W-1 and W-2 show? Options: (a) hide the predicted rows, (b) show actual results so far with in-transit orders listed separately, (c) show an estimate from a simple placeholder. | Consider as an average of past 4 weeks(W-3 to W-6) if present if not then consider 35%, howerver I'll give the logic when I create the dashboard | Predicted RTO % for W-1 and W-2 = average RTO % of W-3 to W-6, or 35% when no settled week exists. Your own logic replaces this later. | Applied, see F06 |
| Q30 | Prediction | Will your logic give one predicted RTO % per week (as in your brief), or a delivery probability for each order? | Predicted rto% as of now | One predicted RTO % per week. | Applied |
| Q31 | Periods | A week becomes settled on the third Monday after it ends, 15 days after its Sunday. From then, an order still in transit counts as RTO, and the week is corrected if that order is delivered later. Is 15 days right for your delivery times? | not exactly 15 days since if today is wednesday it becomes 17 days, so it is W-2 and W-1 i.e. predicted rest is settles (considering RTO of all in transit) | The rule is by week, not by days: W-1 and W-2 are predicted; W-3 and older are settled, with in-transit orders counted as RTO. | Applied |
| Q32 | Periods | By the same rule a month stays marked as predicted for 15 to 21 days after it ends (you mentioned 1 to 2 weeks). Keep the same rule, or settle months sooner? | Month settles 10 days into the next month with a potential of correction if extra orders are delivered | A month settles on the 10th of the next month and is corrected if more orders are delivered later. | Applied, see F07 |
| Q33 | Periods | How much history should the screen show (the screenshot shows 6 weeks)? Should old periods ever be locked? | Show 6 weeks, with old data stored at the backend, and create another section where data shows weekwise in a tabular form for the complete history as a csv which is open to download and saved in the DB | The screen shows 6 weeks. New History page: every week since onboarding in one table, downloadable as CSV. Weekly results are saved in the database. | Applied |
| Q34 | Daily snapshot | "Revenue today" can only be the value of orders placed today, because nothing placed today is delivered yet. OK to label it "Revenue (orders placed)" and leave out orders already cancelled? | yes this is the total gross revenue, so the order value \* non cancelled order | The home page shows Gross Revenue = order value of non-cancelled orders. | Applied, see F05 |
| Q35 | Daily snapshot | Is "last 7 days" the 7 completed days ending yesterday, or today plus the previous 6 days? | Including today | Last 7 days = today and the 6 days before it. | Applied |
| Q36 | Daily snapshot | Should the cards show ad spend with GST, the same as the P&L? I also added ROAS, cost per order and average order value as optional cards. Keep or drop? | yes we can have the initial spends and other data in the home page with GST | Home page amounts include GST. ROAS, cost per order and average order value stay on the page. | Applied |
| Q37 | Display | Shopdeck has an "Other Spends" section under Net Profit. Do you want sellers to add their own costs (packaging, salaries, tools) and see profit after them? | Ignore this section as of now | Other Spends removed. | Applied |
| Q38 | Display | Extra rows: I added RTO Orders. Should In-Transit Orders, Unshipped Orders or Delivered % also be rows, or stay in tooltips? | You can add them, while creating if I find them useless, we will remove them however maintain everything in database so that in case we want to add anything extra we can add later | Added rows: In-Transit Orders, Lost Orders, Delivered % and the awaiting-AWB count. Every field is stored, so rows can be added or removed later. | Applied |
| Q39 | Display | Number format: whole rupees with Indian digit grouping (₹4,63,611), percentages to two decimals, costs with a minus sign as on Shopdeck. Each row is rounded to whole rupees so the rows always add up. OK? | Ok | No change. | Applied |
| Q40 | Access | Who sees what? Each seller sees only their own brand and your team can open any brand. Do you also want one view that adds up all brands? | Yes sounds good. | Sellers see their own panel. Your team gets a master panel with every seller and a switch to open any one of them. | Applied, see F08 |
| Q41 | Access | The Shopdeck screen has a button at the top right that looks like an export. Do you want a download of the table (Excel or CSV)? | Yes, lifetime/ select a custom period and download that this feature will be helpful | Export: lifetime or a custom period, as CSV or Excel. | Applied |
| Q42 | Build | How fresh should the numbers be? | Refreshed twice every day - one at say 8 AM in the morning and one 8PM, anythign you would suggest? | Full refresh at 8 AM and 8 PM. Suggested addition: a light hourly pull for today's numbers. | Applied, see F09 |
| Q43 | Build | How far back should the P&L go when a brand is first connected? Shopify gives an app only the last 60 days of orders unless Shopify approves it for full order history. | when first conncted, it will mainly be new sopify pannel if old, also take from the day of creation as of now | History is pulled from the day the store was created. Stores older than 60 days need Shopify's read_all_orders permission. | Applied |
| Q44 | Costs | Payment gateway fees on prepaid orders and COD remittance fees are not on the Shopdeck screen. Do you want them as a cost row? | No, skip these for now | Not included. | Applied |

## Appendix B. Pages the data-source rows were checked against

- Shopify Order object: https://shopify.dev/docs/api/admin-graphql/latest/objects/Order (copy dated 22 Dec 2026)
- Shopify InventoryItem object: https://shopify.dev/api/admin-graphql/latest/objects/InventoryItem (copy dated 22 Dec 2026)
- Shopify orders query: https://shopify.dev/api/admin-graphql/latest/queries/orders (search result seen 23 Dec 2026)
- Meta Ad Account Insights: https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-account/insights (copy dated 26 Oct 2026)
- Google Ads API forum, daily cost query: https://groups.google.com/g/adwords-api/c/-LO2XLjipvk (search result seen 23 Dec 2026)
- AiShyp app on the Shopify App Store: https://apps.shopify.com/aishyp (copy dated 19 Oct 2026). It says the app reads Shopify order history from the last 60 days.
- AiShyp API page: https://documenter.getpostman.com/view/33711269/2sBXc7Kiq3 (read in the browser on 23 Dec 2026: 10 requests, no saved sample responses).
- Delhivery help pages on order states: https://help.delhivery.com/docs/track-orders and https://help.delhivery.com/docs/domestic-orders (search results seen 23 Dec 2026)
- Scalerbees website, for the colour theme of the design: https://scalerbees.com/ (read in the browser on 23 Dec 2026).
- Meta Ads Insights API, permission needed: https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights (search result seen 23 Dec 2026).
- Meta Marketing API authorization and access levels: https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization (search result seen 23 Dec 2026).
- Shopify changelog, legacy custom apps can't be created after 1 January 2026: https://shopify.dev/changelog/posts/legacy-custom-apps-can-t-be-created-after-january-1-2026 (search result seen 23 Dec 2026).
- Shopify, get API access tokens for Dev Dashboard apps (client credentials grant): https://shopify.dev/docs/apps/build/dev-dashboard/get-api-access-tokens (read 23 Dec 2026).
- Shopify Help, custom apps and the role needed to build them: https://help.shopify.com/en/manual/apps/app-types/custom-apps (read 23 Dec 2026).
- Shopify, distribution methods, and the IP allowlist rule for custom apps on stores outside the owner's organisation: https://shopify.dev/docs/apps/launch/distribution/select-distribution-method and https://shopify.dev/changelog/posts/ip-allowlists-are-now-required-for-custom-apps-installed-outside-your-organization (read 23 Dec 2026).
