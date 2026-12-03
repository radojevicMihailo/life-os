# Single-Machine Fly.io deployment

This configuration runs Next.js and PostgreSQL 16 together on **one shared-cpu-1x Machine with 512MB RAM and one 1GB volume** in Ashburn (`iad`). There is no managed database or separate database Machine. PostgreSQL listens only on loopback. The web app requires a single access password supplied as a Fly secret. Use a unique randomly generated password of at least 24 characters and save it in a password manager. The browser session lasts 30 days after the last authenticated page visit and renews automatically while the app is used; changing the password invalidates existing sessions.

The earlier 256MB configuration caused memory and I/O pressure with database connection timeouts on investment pages; 512MB restored normal page loading. Node's old-generation heap remains capped at 128MB and PostgreSQL uses 16MB shared buffers, 12 connections and one autovacuum worker. Production route bundles and background workers share one application connection pool. Observe real memory usage and database size. A Machine failure or deployment causes downtime; there is no replica. Never scale this design above one Machine: each volume would contain an independent database.

## First deployment

The existing local database is not migrated in place. Only training configuration was copied to the new local database: activity tags and groups, custom fields, exercises and groups, workout plans, and splits with their days and links. Recorded activities and other modules' data were omitted. Keep the old database until the transfer to Fly is verified.

The selective export has been prepared locally as the Git-ignored `backups/training-config-import.sql`. It contains only training configuration and refuses to run if the destination already has training records or unexpected fields. After the first Fly deployment, before creating training data there, upload and apply it:

```sh
fly ssh sftp shell --app "$LIFE_OS_APP"
# In the SFTP shell: put backups/training-config-import.sql /tmp/training-config-import.sql
# Then press Ctrl+C to leave the SFTP shell; it does not accept an `exit` command.
fly ssh console --app "$LIFE_OS_APP" -C 'chown postgres:postgres /tmp/training-config-import.sql'
fly ssh console --app "$LIFE_OS_APP" -C 'gosu postgres psql -X -v ON_ERROR_STOP=1 -d life_os -f /tmp/training-config-import.sql'
fly ssh console --app "$LIFE_OS_APP" -C 'rm /tmp/training-config-import.sql'
```

Verify the configuration pages and counts before deleting the old local database. Local full backups of both databases were saved in `backups/` before the local transfer; keep these files private and off Git.

Install `flyctl`, log in with `fly auth login`, then run these commands from the repository root. The example generates a globally unique app name; replace the `life-os` prefix with your preferred name before running it. Check the printed name before creating the app. No app name is committed in `fly.toml`.

```sh
export LIFE_OS_APP="life-os-$(openssl rand -hex 4)"
printf 'Creating Fly app: %s\n' "$LIFE_OS_APP"
fly apps create "$LIFE_OS_APP"
fly config validate --strict --app "$LIFE_OS_APP"
fly volumes create life_os_data --app "$LIFE_OS_APP" --region iad --size 1
LIFE_OS_ACCESS_PASSWORD=$(openssl rand -base64 36)
printf 'Save this password in your password manager: %s\n' "$LIFE_OS_ACCESS_PASSWORD"
printf 'LIFE_OS_ACCESS_PASSWORD=%s\n' "$LIFE_OS_ACCESS_PASSWORD" | fly secrets import --stage --app "$LIFE_OS_APP"
unset LIFE_OS_ACCESS_PASSWORD
fly deploy --app "$LIFE_OS_APP" --ha=false --strategy immediate --build-arg "DEPLOYMENT_VERSION=$(git rev-parse HEAD)"
fly machine list --app "$LIFE_OS_APP"
fly volumes list --app "$LIFE_OS_APP"
fly checks list --app "$LIFE_OS_APP"
```

Verify that the lists show exactly one Machine and one attached 1GB volume. Always include `--ha=false` on deploy: the CLI otherwise defaults to creating spare Machines. `immediate` updates this single Machine without a parallel replacement database. Do not use blue/green, canary, automatic volume extension, multiple regions, or horizontal scaling for this layout. If changing the region, change both the configuration and volume creation command before the first deployment.

The access password is required at runtime. If absent or shorter than 24 characters, all private routes remain closed. Do not put the real password in `.env.example`, `fly.toml`, build arguments, or a Git commit. The login form works on desktop and mobile browsers over HTTPS. `/api/health` remains public so Fly can check the Machine. Change the secret to revoke every browser session.

No database secret is needed at build time or in Fly secrets. The entrypoint generates a random app database password in `/data/app-db-password`, initializes `/data/postgres` only when empty, and reuses both on restart. PostgreSQL superuser access uses a local peer-authenticated Unix socket; TCP allows only the application's database role. The app runs as UID 10001, PostgreSQL as its own system user, and the supervisor initializes ownership as root.

Startup waits for PostgreSQL, runs `node scripts/migrate.mjs`, then `node scripts/seed-finance.mjs`, then starts the standalone Next.js server. Migrations and the seed must remain retry-safe. No Fly `release_command` is used because release Machines cannot access this persistent database volume. `/api/health` verifies the app/database health. The supervisor shuts down both processes on termination and exits if either server dies.

`APP_ORIGIN` defaults at runtime to `https://<FLY_APP_NAME>.fly.dev`. Set it explicitly via `fly secrets set --app "$LIFE_OS_APP" APP_ORIGIN=https://your-domain.example` when using a custom domain. Optional integration credentials can be set as Fly secrets; absent cron/shortcut credentials leave those endpoints disabled. Never put credentials in `fly.toml`, Docker build arguments or the image.

## Subsequent deployments and inspection

To deploy automatically after each push to `main`, configure the GitHub Actions workflow in `.github/workflows/deploy.yml` once:

```sh
gh variable set FLY_APP_NAME --repo radojevicMihailo/life-os --body "$LIFE_OS_APP"
fly tokens create deploy --app "$LIFE_OS_APP" --expiry 8760h --name github-actions-life-os | gh secret set FLY_API_TOKEN --repo radojevicMihailo/life-os
```

Run these commands while signed in to Fly and GitHub. The token is scoped to this Fly app, lasts one year, and is stored only as a GitHub Actions secret. Rotate it before expiry. The workflow builds remotely, keeps the single-Machine deployment flags below, and can also be started manually from GitHub Actions. A push to `main` that adds the workflow triggers its first deployment. Inspect the run in GitHub Actions and verify the Fly health checks afterward.

```sh
fly deploy --app "$LIFE_OS_APP" --ha=false --strategy immediate --build-arg "DEPLOYMENT_VERSION=$(git rev-parse HEAD)"
fly logs --app "$LIFE_OS_APP"
fly status --app "$LIFE_OS_APP"
fly ssh console --app "$LIFE_OS_APP" -C 'df -h /data'
fly ssh console --app "$LIFE_OS_APP" -C 'gosu postgres psql -d life_os -c "SELECT pg_size_pretty(pg_database_size(current_database()));"'
```

The workflow passes the Git commit SHA as `DEPLOYMENT_VERSION` at build time. Next.js embeds this deployment ID in the standalone server and browser assets so navigation across deployments can refresh the page. Manual deployments must pass the same build argument as shown above. When a finance form references a Server Action missing from the new build, the server rejects it before execution and the error panel offers **Osveži aplikaciju**. This performs a full reload; the rejected submission is not replayed. Re-enter and submit the form after refreshing. A tab loaded before this recovery UI was deployed still needs a manual browser refresh.

Take an off-Machine backup before deployments that change the schema. Keep old image references for code rollback, but do not assume old code is compatible with a newer schema. Do not downgrade PostgreSQL or erase `PG_VERSION`; a major version upgrade needs an explicit export/restore procedure. A missing password on an existing volume fails startup rather than silently rotating credentials.

## Backups and recovery

Stream a consistent custom-format database backup directly to your computer. Do not add a pseudo-terminal, since it can corrupt binary output. The command does not store a second copy on the small data volume.

```sh
mkdir -p backups
fly ssh console --app "$LIFE_OS_APP" --quiet --command /usr/local/lib/life-os/backup.sh > "backups/life-os-$(date +%Y%m%d-%H%M%S).dump"
```

Check the command's exit status and inspect the dump with PostgreSQL 16 `pg_restore --list`; regularly test a restore into a disposable database. Store backups somewhere durable off this Machine. Logical dumps omit the generated password and cluster roles by design; a fresh deployment creates the role/database/password before restoration.

For a **new recovery app and new volume**, deploy once to initialize its database. Upload the chosen dump using `fly ssh sftp shell --app RECOVERY_APP` (`put LOCAL_DUMP /tmp/restore.dump`). During the maintenance window, with no writes from clients, restore through the local PostgreSQL superuser, assigning restored objects to the app role:

```sh
fly ssh console --app RECOVERY_APP --command 'gosu postgres pg_restore --dbname=life_os --clean --if-exists --no-owner --no-acl --role=life_os /tmp/restore.dump'
```

Verify restore output, restart the recovery Machine to re-run outstanding migrations/seed, and verify records before directing traffic to it. Restoring with `--clean` replaces destination objects: use the recovery app, never your only production database. Remove the uploaded dump afterward. For a strict no-writes restore window, restore locally into a disposable PostgreSQL 16 instance first, then plan recovery cutover separately.

The configuration also keeps five days of Fly volume snapshots. These are supplemental; Fly explicitly says snapshots should not be the primary backup method. Snapshot recovery restores the whole volume, including its password file:

```sh
fly volumes snapshots list VOLUME_ID --app "$LIFE_OS_APP"
fly volumes create life_os_data --app RECOVERY_APP --region iad --size 1 --snapshot-id SNAPSHOT_ID
```

Create the recovery volume before deploying the recovery app and ensure only that volume is available for attachment. Keep the original volume until recovery has been verified.

## Local image verification

```sh
docker build --build-arg "DEPLOYMENT_VERSION=$(git rev-parse HEAD)" -t life-os-single .
docker volume create life-os-smoke
docker run --name life-os-smoke --memory=512m --cpus=1 -e LIFE_OS_ACCESS_PASSWORD=life-os-disposable-smoke-password-2026 -p 127.0.0.1:3000:3000 -v life-os-smoke:/data life-os-single
```

Run `node test/infra/deployment-skew.mjs` to build a disposable Next.js fixture with the repository config and verify deployment identity, rejection of unknown actions without mutation, and successful current actions. It requires a localhost listener and never accesses the application database.

For an automated disposable test of health, backups, restart persistence and database-exit supervision, run `bash test/infra/smoke.sh life-os-single` after building the image. It creates and removes its own container and volume.

For a browser check of account, category, expense, JSON export and finance pages at 360, 390 and 430 px, run `bash test/infra/browser-smoke.sh life-os-single`. This starts and removes a disposable container on local port 3210. Install Playwright Chromium with `pnpm exec playwright install chromium`, or set `LIFE_OS_E2E_CHANNEL=chrome` to use an installed Chrome browser. Set `LIFE_OS_E2E_PORT` if port 3210 is occupied. The browser check does not replace testing on a physical phone.

From another terminal, check `curl --fail http://localhost:3000/api/health`, create a disposable record, restart the container, and confirm that record survives. Check `docker stats --no-stream life-os-smoke` under representative usage. `docker stop life-os-smoke` should stop both servers cleanly. Remove the disposable container/volume only after testing.

References: [Fly configuration](https://fly.io/docs/reference/configuration/), [deploy CLI and HA option](https://fly.io/docs/flyctl/deploy/), [volumes](https://fly.io/docs/volumes/overview/), [volume snapshots](https://fly.io/docs/volumes/snapshots/).

## iPhone expense shortcut

The signed shortcut is downloaded from authenticated **Finansije → Podešavanja → Brzi unos sa iPhone-a** (`GET /api/finance/shortcut`). It prompts for an RSD amount and an expense category, and posts to `/api/finance/transactions` using its own bearer token. Only that exact POST bypasses browser-session authentication; bearer validation and permanent idempotency protection remain required. Browser passwords are never embedded in the shortcut.

Provisioning uses `SHORTCUT_TOKEN_HASH` and `ACCESS_TOKEN_PEPPER` as Fly secrets and a signed file at `/data/shortcuts/expense.shortcut`. The directory must be traversable and the file readable by UID/GID `10001:10001` (`app`); keep the file mode `0600`. The file survives app deployments on the existing volume. It contains a private transaction credential, so never put it in `public/`, Git, build arguments, or a public download link. Off-machine copies belong in private backups. Regenerating with a new token requires updating its hash and downloading the replacement shortcut on the phone.

To regenerate, use `python3 scripts/iphone-shortcut.py PRIVATE_CONFIG.json UNSIGNED.shortcut`, then on macOS use `shortcuts sign --mode anyone --input UNSIGNED.shortcut --output SIGNED.shortcut`. Private config contains an HTTPS `origin`, raw `token`, `accountId`, `accountName`, and `categories` as an array of `{ "id": "…", "name": "…" }`. Verify the account is active and denominated in RSD, and include only active expense categories. Names/IDs are captured when the shortcut is generated; regenerate if its categories or default account change. Test the generator with `python3 scripts/iphone-shortcut.test.py`.

On the phone, open the settings page in Safari, download/open the signed file, choose **Add Shortcut**, and allow its Life OS connection on first use. Optionally choose **Add to Home Screen** from the shortcut details. Cancellation before sending writes nothing. After an ambiguous network failure, check the transaction list before starting a fresh run; a fresh run intentionally has a fresh idempotency key.
