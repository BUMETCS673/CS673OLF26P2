# CI/CD

What runs, when, and what to do when it goes red.

## The pipeline

```
   push to a feature branch
            |
            v
      open a PR ------------> CI ---------> [ci-ok] --- required to merge
                              |
                              +-- Backend lint          ruff check (ruff format advisory)
                              +-- Backend tests sqlite  pytest, coverage >= 90%
                              +-- Backend tests pg      pytest against Postgres 18
                              +-- Migrations            db upgrade, db check, downgrade round-trip
                              +-- Frontend              eslint, npm test, vite build
                              +-- Docker                build the backend prod image, Trivy scan, boot the stack
                              |
                         CodeQL (separate workflow, security + quality)
            |
            v
     merge to develop
            |
            v
          CI  (no CD: develop has nothing to deploy to)
            |
            v
   merge develop to main
            |
            v
          CI ---> CD ---> Render backend + Cloudflare Worker, then poll /api/health
```

Three workflows:

| File | Trigger | Purpose |
|---|---|---|
| `.github/workflows/ci.yml` | every PR; pushes to `develop`/`main` | lint, test, build, image and stack checks |
| `.github/workflows/codeql.yml` | pushes/PRs to `develop`/`main`; Mondays 06:00 UTC | static analysis into the Security tab |
| `.github/workflows/cd.yml` | CI completing successfully on `main` | publish images, deploy |

CD uses `workflow_run`, not `push`. That is deliberate: a `push` trigger would let CD
start on a commit whose tests were still running or had already failed.

## Environments

| Branch | Environment | Deploys to |
|---|---|---|
| `main` | `production` | the Render backend and the Cloudflare Worker |

There is one set of Render services, deployed from `main` only. CD doesn't run for `develop`.

Images land in GHCR either way, tagged three ways — the commit SHA (what a rollback
pins to), the environment name, and `latest` (only ever `main`).

## Running things locally

Unchanged by any of this. `docker-compose.yml` pins the `dev` build targets, so
`docker compose up` still gives you Flask's reloader and Vite's hot reload.

```sh
cd code
cp .env.example .env
docker compose up --build
```

Backend tests and linters, without Docker:

```sh
cd code/backend
pip install -r requirements.txt -r requirements-dev.txt
pytest                      # in-memory SQLite
ruff check .                # this one is the CI gate
ruff format --diff .        # advisory only -- see "Deliberate omissions"

# The same suite against real Postgres, the way the backend-test-postgres job runs it:
docker compose up -d postgres
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/cadence pytest
```

Frontend:

```sh
cd code/frontend
npm ci
npm test
npm run build
npx eslint .
```

### Database migrations

Schema changes are versioned files under `code/backend/migrations/versions/`, applied with
`flask db upgrade`. This supersedes decision **D3** ("no migrations yet"), which was fine
while nothing was deployed — but `db.create_all()` only creates *missing* tables. It will
not add a column to a table that already exists, so the first schema change after a real
deploy would otherwise mean hand-written SQL against live data.

After changing a model:

```sh
cd code/backend
export FLASK_APP=wsgi.py
flask db migrate -m "add cards.difficulty"   # writes a new migration
# READ the generated file before committing it
flask db upgrade
```

Autogenerate is reliable for added columns, indexes and tables, and **wrong** for renames —
a renamed column looks like a drop plus an add, which silently discards the data. Fix
those by hand.

CI enforces this: the Migrations job applies every migration to an empty Postgres, then
runs `flask db check`, which fails if the resulting schema differs from the models. A model
change without a migration cannot reach `develop`. It also round-trips
`downgrade base` → `upgrade`, so a broken `downgrade()` is caught now rather than when
someone urgently needs it.

`flask init-db` still exists, but only for throwaway local databases — it calls
`create_all()` and then stamps the revision table so a later `upgrade` doesn't try to
recreate everything. For an **existing** database that predates migrations, bring it under
control without recreating it:

```sh
flask db stamp 0001_initial_schema
```

## Deploy targets: one-time Render setup

Nothing below is automated, and the `deploy` job **skips with a warning** rather than
failing until it is done. So the pipeline is green in the meantime.

1. **Create the blueprint.** Sign in at [dashboard.render.com](https://dashboard.render.com)
   with the GitHub account that can see `BUMETCS673/CS673OLF26P2`, then
   **New → Blueprint** and pick the repo. It reads `render.yaml` at the root and proposes
   `cadence-valkey` and `cadence-backend`, both on the free tier. Postgres lives on Neon,
   so before the first deploy, create a free Neon project (Postgres 18, region AWS
   US East 2 Ohio), copy its **direct** connection string (the host without `-pooler`),
   and set it as `DATABASE_URL` on `cadence-backend`'s **Environment** tab.

2. **Copy the deploy hook.** On `cadence-backend`: **Settings → Deploy Hook → Copy**. It's a
   URL containing a secret key, so treat it like a password.

3. **Create the GitHub Environments.** Repo **Settings → Environments → New environment**,
   named exactly `production`. Add one secret:

   | Secret | Value |
   |---|---|
   | `RENDER_BACKEND_DEPLOY_HOOK` | the backend hook URL |

   and one variable:

   | Variable | Value |
   |---|---|
   | `APP_URL` | the site's public URL, `https://cadence.<subdomain>.workers.dev` |

   `APP_URL` is what the post-deploy health poll checks. Leave it unset and the deploy
   still runs, just unverified.

   There is one set of Render services, and it's production, so only a green merge to
   `main` deploys.

4. **Set the AI settings.** On `cadence-backend`'s **Environment** tab, set
   `GEMINI_API_KEY` and `GEMINI_MODEL` (`gemini-3.5-flash`). Both are `sync: false`, so
   they are always entered by hand and never stored in the repo. `AI_PROVIDER` comes from
   `render.yaml` as `gemini`. To fall back to sample cards, set
   `AI_PROVIDER=fake`. To switch to `gemini-3.5-flash-lite`, set `GEMINI_MODEL` and raise
   `AI_SITE_DAILY_LIMIT`.

The `production` environment has no required reviewer, so a green merge to `main`
deploys without a second approval.

Doing it twice, with separate Render services for a staging environment deployed from
`develop`, is the fuller setup. That would mean adding `develop` back to CD's trigger.

### Free-tier behaviour worth knowing

- Free web services **sleep after 15 minutes idle**. The first request to a cold
  deployment takes ~30 seconds. That is why CD's health poll allows 10 minutes before
  giving up — it is not a hung deploy.
- Neon's free plan suspends an idle database after 5 minutes. The first query after that
  waits a moment while it resumes.
- Migrations run automatically: the backend image's start command (the `prod` stage's `CMD`) runs
  `flask db upgrade` before starting gunicorn. This is safe only with a single instance. A failed migration means gunicorn
  never starts, so the health check fails and the old version keeps serving. Every wake
  from sleep re-runs the upgrade, which is a no-op once the database is at head.
- Gemini's free tier allows **20 requests a day** for the whole project. The site caps
  itself at 18 (`AI_SITE_DAILY_LIMIT`) and each user at 10, in a rolling 24 hours.

## Deploy targets: one-time Cloudflare setup

The frontend is a Cloudflare Worker (`code/frontend/wrangler.jsonc`). Cloudflare serves the
built files, and the Worker forwards `/api` and the OAuth paths to the backend on Render. Until
this is done, CD skips the Worker deploy with a warning.

1. **Create a Cloudflare account** at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up).
   The free plan is enough.

2. **Pick a `workers.dev` subdomain.** Open **Workers & Pages** in the dashboard. The first visit
   asks for an account subdomain. The site will then live at
   `https://cadence.<subdomain>.workers.dev`, where `cadence` is the `name` in `wrangler.jsonc`.

3. **Create an API token.** **My Profile → API Tokens → Create Token**, then use the
   **Edit Cloudflare Workers** template. Under **Account Resources**, include only your account.
   Cloudflare shows the token once, so copy it straight into step 6.

4. **Copy the account ID.** It's on the right of the **Workers & Pages** overview page.

5. **Copy a QStash token for waking the backend.** Sign up at
   [console.upstash.com](https://console.upstash.com), open **QStash**, and copy
   `QSTASH_TOKEN`. The Worker uses it to publish a health check that starts a sleeping backend.

6. **Add them to the `production` GitHub Environment.** Repo **Settings → Environments →
   production**. Add four secrets:

   | Secret | Value |
   |---|---|
   | `CLOUDFLARE_API_TOKEN` | the token from step 3 |
   | `CLOUDFLARE_ACCOUNT_ID` | the account ID from step 4 |
   | `API_ORIGIN` | the backend's public address, from `cadence-backend`'s service page |
   | `QSTASH_TOKEN` | the token from step 5 |

   `API_ORIGIN` is only `https://` and the host, with no path. It's a secret so the public
   Actions logs mask it.

`PUBLIC_URL` on `cadence-backend` and `APP_URL` are both the `workers.dev` address. Change them
together: `PUBLIC_URL` names the OAuth issuer, and the MCP smoke test checks it matches `APP_URL`.
MCP clients added with an old address need reconnecting.

For `wrangler dev` on your own machine, put `API_ORIGIN=...` in `code/frontend/.dev.vars`. It's
gitignored.

## Branch protection

CI only actually protects anything once merges are blocked on it. `ci-ok` is the single
check to require — job names change whenever the pipeline is restructured, which either
silently un-requires them or wedges the branch, but that name never does.

`main` and `develop` are protected in two places.

The repository ruleset **ruleset-1** (Settings → Rules → Rulesets) applies to both
branches:

- `CI passed`, the `ci-ok` job's display name, is the one required status check. The
  branch doesn't have to be up to date with its base first (`strict` is off).
- A pull request with one approving review. Pushing after an approval dismisses it.
- No force-pushes and no deletion.

Classic branch protection on both branches adds one rule the ruleset doesn't have:
review conversations must be resolved before merging.

Check what's in place:

```sh
gh api repos/BUMETCS673/CS673OLF26P2/rulesets --jq '.[] | "\(.id) \(.name) \(.enforcement)"'
gh api repos/BUMETCS673/CS673OLF26P2/rulesets/<id> --jq '.rules[] | .type'
gh api repos/BUMETCS673/CS673OLF26P2/branches/develop/protection \
  --jq '{reviews: .required_pull_request_reviews.required_approving_review_count, conversations: .required_conversation_resolution.enabled}'
```

## When CI goes red

| Job | Likely cause | Fix |
|---|---|---|
| Backend lint | ruff found a style or import-order problem | `cd code/backend && ruff check --fix .` |
| Backend tests (sqlite) | a genuine test failure | reproduce with `pytest` |
| Backend tests (postgres) | SQLite tolerated something Postgres doesn't — a dialect-specific type, or a query relying on SQLite's loose typing | reproduce with the `TEST_DATABASE_URL` command above |
| Backend tests, "Required test coverage not reached" | new code arrived without tests | add tests, or argue the threshold down in `ci.yml` |
| Frontend, eslint | most often `react-hooks/exhaustive-deps` — an effect reading a value it doesn't list | add the dependency; don't silence the rule |
| Frontend, build | a bad import path or broken JSX | `npm run build` locally |
| Docker, "Build backend image" | the Dockerfile itself broke | `docker build --target prod code/backend` |
| Docker, "Start the stack" | a container exited during boot | read the "Container logs" step, which only appears on failure |
| Docker, "Backend answers /api/health" | Flask is up but erroring, usually the database connection | same logs step |
| Docker, "Scan backend image" | Trivy found a fixable HIGH/CRITICAL CVE in a base image or dependency | bump the base image tag or the dependency; unfixable ones are already ignored |
| **Migrations, "flask db check"** | a model changed without a matching migration | `cd code/backend && FLASK_APP=wsgi.py flask db migrate -m "what changed"`, read the generated file, commit it |
| Migrations, "downgrade to base and back up" | a migration's `downgrade()` is wrong or incomplete | fix `downgrade()` in the migration file |
| Docker and both backend test jobs fail together, with `toomanyrequests` or 429 in the log | Docker Hub's anonymous pull limit | re-run the failed jobs |
| CD, deploy skipped | the Render hooks aren't set in `production` | the setup section above — this is a warning, not a failure |
| CD, health poll timed out | Render build failed, or a cold start took over 10 minutes | Render dashboard → the service → Events |

## Rolling back

Images are tagged by SHA, so a rollback is a redeploy of a known-good commit rather than
a revert-and-wait:

```sh
# What's currently published
gh api /orgs/BUMETCS673/packages/container/cs673olf26p2%2Fbackend/versions \
  --jq '.[0:5] | .[] | .metadata.container.tags'
```

Then either redeploy that commit from the Render dashboard (**Deploys → Redeploy** on the
last good one), or revert the merge on `develop` and let the pipeline run forward. Prefer
the revert if the bad commit is going to confuse anyone looking at history.

## Deliberate omissions

Worth being able to defend in the progress report:

- **No end-to-end browser tests.** The Docker job proves the stack boots and the API
  answers, but nothing drives the UI. Playwright covering signup → create deck → add card
  is the next thing worth adding.
- **Action versions pinned to major tags** (`actions/checkout@v7`), not SHAs. Dependabot
  tracks the majors. SHA pinning is the stricter supply-chain posture and costs little if
  the team wants it.
- **`ruff format` is advisory, not a gate.** It would rewrite many of the backend's
  files, all cosmetic, and it collapses the aligned end-of-line comments used throughout
  (see the `parametrize` lists in `tests/test_auth.py`). `ruff check` — the half that
  finds actual problems — *is* blocking. To make formatting blocking: run `ruff format .`
  once, land it as its own commit so it never mixes with a behaviour change, then drop
  `continue-on-error` from that step. Start of an iteration, not the middle.
- **No load or performance testing.** Out of scope for the free tier.