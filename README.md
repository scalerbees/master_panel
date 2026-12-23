# Scalerbees seller panel

Shows each D2C seller the weekly and monthly profit and loss of their store, and shows the Scalerbees team every seller.

- Commands and rules: `CLAUDE.md`
- Full spec: `docs/SPEC.md`
- Decisions made during the build: `docs/DECISIONS.md`

## Run it on your computer

Install [Node.js 24](https://nodejs.org) and [Docker Desktop](https://www.docker.com/products/docker-desktop/), then run these from this folder:

```sh
npm install
npm run setup
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000. The page should say the database is connected.
