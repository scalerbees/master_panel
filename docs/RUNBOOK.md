# Running the panel

How to put it online, look after it, and what to do when something fails. Run commands from the top folder.

## 1. What you need

| What | Where it goes |
|---|---|
| A Neon database: AWS Singapore, PostgreSQL 18. Use the **direct** connection string (turn "Connection pooling" off in Neon's Connect window) | `DATABASE_URL` |
| `SESSION_SECRET` and `SECRETS_ENCRYPTION_KEY` | Make two new ones for the live panel: run `node -e "console.log(crypto.randomBytes(32).toString('base64'))"` twice |
| A Meta access token that can read every seller's ad account | `META_ACCESS_TOKEN` |
| AiShyp's production API key | `AISHYP_PRODUCTION_API_KEY` |

Keep the two made keys in a password manager. **If `SECRETS_ENCRYPTION_KEY` is lost, every seller's Shopify secret has to be typed in again.** The app and the worker must have the same values.

## 2. Put it online

The files for [Render](https://render.com) are ready (`render.yaml`). Any host that runs Node.js 24 works with the same commands.

1. The code to put online must be on the `main` branch.
2. In Render: New, Blueprint, pick this repository. Render reads `render.yaml` and asks for each value of section 1. The build also brings the database up to date.
3. In GitHub, open the repository's Settings, Secrets and variables, Actions. Under **Secrets** add the five values of section 1. Under **Variables** add `PANEL_LIVE` with the value `yes`. This starts the timer of `.github/workflows/worker.yml`.
4. Make the first team admin. In your own terminal, with the live database address in place of the dots:

   ```sh
   DATABASE_URL='...' npm run admin:add
   ```

5. Open the address Render gives, choose "Scalerbees team sign in", and sign in. Add the rest of the team under Admin.

Never run `npm run db:seed` or `npm run demo` for the live panel. They refuse any database that is not on your own computer.

## 3. Add a seller

1. All sellers, **Add seller**. Fill in the details, rates and first password, and save. The panel makes the seller ID.
2. Make the Shopify app as described beside the form, paste its client ID and secret, and press **Check connection**. It must show four ticks.
3. Add the ad account and press **Check access**.
4. Fill in the AiShyp customer code and save. The first data pull starts, and can take an hour for a large store.
5. Give the seller their ID and password directly.

Hand-check the first seller: compare one finished week with Shopify and Meta before you share the login.

## 4. When something fails

| What you see on All sellers | What to do |
|---|---|
| Shopify not connected | Open the setup. The reason is beside the connection. Usually the app was removed or its secret was changed: paste the new secret and check again. |
| Meta sync failed | Press Check access in the setup. If it says No access, give access in Meta's business settings. If every seller fails, the Meta token has ended: replace it at the host and in GitHub. |
| Last refresh is over 13 hours old | The worker is not starting. In GitHub, open Actions, Data refresh, and look at the last run. Run workflow starts it by hand. |
| Products missing cost | Fill in the cost per item in Shopify. Orders already pulled keep the estimate of 25% of the price; new orders use the real cost. |
| Unmapped AiShyp status | Admin, AiShyp statuses: choose what the new status counts as. |
| Data is being pulled, for hours | Run the worker by hand in GitHub. A pull that was cut off starts again and does no harm twice. |

A seller who is locked out can try again after 15 minutes, or an admin unlocks them in the setup. The worker's log names the seller number and the reason, never a key.

## 5. Back up and put back

Neon's free plan can go back only a few hours. Make your own copy every week, and before each update:

```sh
docker run --rm postgres:18-alpine pg_dump --format=custom --no-owner 'THE DATABASE ADDRESS' > panel-backup.dump
```

The file holds the sellers' data: keep it somewhere private, never in this repository. To put it back, make a new, empty Neon database and run these two commands. The first makes the two roles that keep sellers apart, which a backup does not hold:

```sh
docker run --rm postgres:18-alpine psql 'THE NEW DATABASE ADDRESS' -c "CREATE ROLE panel_seller NOLOGIN" -c "CREATE ROLE panel_job NOLOGIN" -c "GRANT panel_seller, panel_job TO CURRENT_USER WITH SET TRUE, INHERIT FALSE"
docker run --rm -i postgres:18-alpine pg_restore --no-owner --single-transaction --dbname='THE NEW DATABASE ADDRESS' < panel-backup.dump
```

If the first says a role already exists, go on with the second. Then change `DATABASE_URL` at the host and in GitHub. The keys of section 1 are not in the backup.

## 6. Update

1. Make a backup.
2. Run `npm run check` and `npm run test:screens` on the new code.
3. Merge to `main`. The host builds it and brings the database up to date before it switches over.

To go back, choose Rollback on the last good version at the host.

## 7. When to pay

Watch these once a month: the database passes 800 MB or 80 compute-hours, the first page of the day is too slow, or sellers use the panel daily (SPEC.md B45).
