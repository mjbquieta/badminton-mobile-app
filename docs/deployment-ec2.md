# Matchly EC2 Production Deployment Checklist

This guide deploys the Matchly web app, PostgreSQL 16 database, and Caddy automatic-TLS reverse proxy using [docker-compose.yml](../docker-compose.yml) and [Caddyfile](../Caddyfile).

## 1. Prerequisites

- Ubuntu 22.04 or 24.04 EC2 instance (recommended minimum: `t3.small`, 20+ GB encrypted gp3 EBS volume).
- Elastic IP assigned to the instance.
- DNS `A` record pointing `MATCHLY_DOMAIN` (e.g., `matchly.example.com`) to the Elastic IP before starting Caddy so Let's Encrypt TLS issuance succeeds.
- Docker Engine and the Docker Compose plugin installed (`docker compose version`).

## 2. Firewall & Security Group Rules

Configure **both** the AWS EC2 Security Group and host UFW to allow only:

| Port | Protocol | Source | Purpose |
|------|----------|--------|---------|
| `22` | TCP | Your admin IP `/32` | SSH access |
| `80` | TCP | `0.0.0.0/0` (`::/0`) | HTTP → HTTPS redirect & ACME challenge |
| `443` | TCP | `0.0.0.0/0` (`::/0`) | HTTPS (Caddy + SSE streaming) |

> **Never expose port `5432`.** In `docker-compose.yml`, PostgreSQL attaches exclusively to the `matchly_internal` Docker network (`internal: true`) with no published host ports.

Optional host UFW setup:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from YOUR_ADMIN_IP/32 to any port 22 proto tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## 3. Clone & Generate `.env` Secrets

```bash
git clone <YOUR_REPO_URL> /opt/matchly
cd /opt/matchly
cp .env.example .env
```

Generate strong random values:

```bash
openssl rand -hex 24      # Use for POSTGRES_PASSWORD (URL-safe)
openssl rand -base64 32   # Use for BETTER_AUTH_SECRET
```

Edit `.env` with production values (ensure `POSTGRES_PASSWORD` matches the password embedded in `DATABASE_URL`):

```env
POSTGRES_DB=matchly
POSTGRES_USER=matchly_app
POSTGRES_PASSWORD=<generated-hex-password>
DATABASE_URL=postgresql://matchly_app:<generated-hex-password>@postgres:5432/matchly

BETTER_AUTH_SECRET=<generated-base64-secret>
BETTER_AUTH_URL=https://matchly.example.com
MATCHLY_DOMAIN=matchly.example.com
```

Lock down file permissions:

```bash
chmod 600 .env
```

## 4. Build & Start Services

```bash
docker compose up -d --build
```

Confirm Postgres is healthy and `web` / `caddy` are running:

```bash
docker compose ps
docker compose logs -f caddy web
```

## 5. Run Drizzle Migrations on the Internal Network

Because PostgreSQL has no public port and the `web` runner image only ships the standalone Next.js build, run migrations from a one-off container built from the `builder` stage attached to the `matchly_internal` network:

```bash
# Build the migrator target containing @matchly/db and drizzle/ SQL files
docker build --target builder -t matchly-migrator -f apps/web/Dockerfile .

# Find the exact Compose internal network name (typically matchly_matchly_internal)
INTERNAL_NET=$(docker network ls --format '{{.Name}}' | grep '_matchly_internal$' | head -n1)

# Run migrations inside the internal network without exposing port 5432
docker run --rm \
  --network "${INTERNAL_NET}" \
  --env-file .env \
  matchly-migrator \
  npm run db:migrate --workspace=@matchly/db
```

## 6. Smoke-Test HTTPS & SSE

```bash
# Verify TLS and security headers
curl -I https://matchly.example.com

# Verify zero-login public API returns 404 (not 500 or 401) for an unknown code
curl -i https://matchly.example.com/api/live/NOPE99

# Verify a real share code serves unbuffered SSE (Caddyfile sets flush_interval -1)
curl -N -H "Accept: text/event-stream" https://matchly.example.com/api/live/<SHARE_CODE>/stream
```

## 7. Schedule Automated PostgreSQL Backups

`scripts/backup-postgres.sh` creates compressed `pg_dump` archives under `/opt/matchly/backups` (`chmod 600`) and rotates backups older than 14 days (`RETENTION_DAYS`).

Test it once manually:

```bash
chmod +x /opt/matchly/scripts/backup-postgres.sh
/opt/matchly/scripts/backup-postgres.sh
```

Schedule daily at `03:00 UTC` via `crontab -e`:

```cron
0 3 * * * /opt/matchly/scripts/backup-postgres.sh >> /var/log/matchly-backup.log 2>&1
```

For off-host disaster recovery, periodically sync `/opt/matchly/backups` to a private encrypted S3 bucket.

### Restore Example

```bash
gunzip -c /opt/matchly/backups/matchly-YYYYMMDDTHHMMSSZ.sql.gz \
  | docker compose exec -T postgres \
      sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

## 8. Routine Upgrades

```bash
cd /opt/matchly
git pull --ff-only
docker compose up -d --build
# Re-run Step 5 whenever new SQL files are added under packages/matchly-db/drizzle/
```
