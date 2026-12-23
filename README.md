# Scalerbees seller panel

Shows each D2C seller the weekly and monthly profit and loss of their store, and shows the Scalerbees team every seller.

- Commands and rules: `CLAUDE.md`
- Full spec: `docs/SPEC.md`
- Putting it online and running it: `docs/RUNBOOK.md`
- Decisions made during the build: `docs/DECISIONS.md`

## Run it on your computer

Install [Node.js 24](https://nodejs.org) and [Docker Desktop](https://www.docker.com/products/docker-desktop/), then run these from this folder:

```sh
npm install
npm run setup
npm run db:up
npm run demo
```

Open http://localhost:3000. It shows the panel with two sample sellers. Every sample login has the password `honey-and-ledger`:

| Who | Signs in with |
|---|---|
| A seller | `SB-7K4M-2QXP` |
| A team admin, on the team sign-in page | `ananya@scalerbees.example` |
| A team member, on the team sign-in page | `dev@scalerbees.example` |
