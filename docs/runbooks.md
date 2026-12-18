# Pariseva Operations Runbooks

Concise standard operating procedures (SOPs) for production deployment, disaster recovery, safety incidents, and customer/provider support.

---

## 1. Production Deployment

### Prerequisites

- Docker Engine & Docker Compose v2 installed on the production host.
- DNS A/AAAA records for `API_DOMAIN` and `ADMIN_DOMAIN` pointing to the server public IP; firewall allowing `80/tcp`, `443/tcp`, `443/udp` (and SSH restricted by IP/key).
- Production `.env` configured at repository root with strong unique values for:
  - `POSTGRES_PASSWORD`
  - `JWT_SECRET` (minimum 32 random chars)
  - `ENCRYPTION_KEY` (minimum 32 random chars)
  - `CORS_ORIGIN` (exact Admin Portal and web origins, e.g. `https://admin.pariseva.in`, no `*`)
  - `API_DOMAIN` (e.g. `api.pariseva.in`), `ADMIN_DOMAIN` (e.g. `admin.pariseva.in`), and `ACME_EMAIL`
  - `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`
  - `OTP_PROVIDER` (`firebase` / `telegram` / `webhook` / `2factor` / `textbelt` / `log`) and its matching credentials (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` or `FIREBASE_SERVICE_ACCOUNT_JSON` when using Firebase Phone Auth)
  - `PUSH_PROVIDER=expo` (default in production) and optional `EXPO_ACCESS_TOKEN`
  - `TRUST_PROXY=1` (matches single Caddy hop for real client IP rate limiting)

### Deploy / Release Steps

1. Pull the latest verified release commit on the production host:
   ```bash
   git fetch --tags origin
   git checkout <release-tag-or-commit>
   ```
2. Build and start/update the production stack (`postgres`, `api`, `admin`, `caddy`):
   ```bash
   docker compose -f infra/docker-compose.prod.yml --env-file .env up -d --build
   ```
3. Run database migrations and initial seed (seed on first deploy):
   ```bash
   docker compose -f infra/docker-compose.prod.yml --env-file .env exec -T api \
     npx prisma migrate deploy
   docker compose -f infra/docker-compose.prod.yml --env-file .env exec -T api \
     npm run prisma:seed
   ```
4. Verify container health, TLS, and API readiness:
   ```bash
   docker compose -f infra/docker-compose.prod.yml ps
   curl -fsS "https://${API_DOMAIN}/v1/health"
   ```
5. Verify load capacity against staging/pre-launch using k6 (`p(95) < 800 ms` at 50 VUs):
   ```bash
   k6 run -e BASE_URL="https://${API_DOMAIN}" infra/k6/load-test.js
   ```

### Mobile APK Builds (Customer & Partner)

Both `apps/customer` and `apps/partner` include `eas.json` and `app.config.js` configured for installable Android `.apk` builds and Expo Push Notifications:

1. Update `EXPO_PUBLIC_API_URL` in `apps/customer/eas.json` and `apps/partner/eas.json` (under `preview` / `production-apk` / `production`) to `https://${API_DOMAIN}`.
2. For Firebase Phone Auth + real Android FCM v1 push notifications, enable **Phone Sign-In** in Firebase Console, add your Android package IDs (`com.pariseva.customer` and `com.pariseva.partner`) + EAS/Play SHA-1 & SHA-256 fingerprints, download `google-services.json`, and place it in each app folder (or upload via `eas env:create --name GOOGLE_SERVICES_JSON --type file`). Set `OTP_PROVIDER=firebase` and configure Firebase Admin credentials in `.env`.
3. Build directly installable `.apk` files with EAS:
   ```bash
   npx eas-cli build -p android --profile production-apk
   ```
   (Run inside `apps/customer` and `apps/partner`.)

### Admin Portal Static Hosting

Build the Admin SPA pointing to your live API:

```bash
VITE_API_URL="https://${API_DOMAIN}" npm run build --workspace=@pariseva/shared
VITE_API_URL="https://${API_DOMAIN}" npm run build --workspace=@pariseva/admin
```

Deploy `apps/admin/dist` to Vercel/Cloudflare Pages or serve it from Caddy, and include that HTTPS origin in `CORS_ORIGIN`.

### Monitoring & Disk Hygiene

- Docker uses `json-file` log rotation (`max-size: 25m`, `max-file: 5`) across all services.
- Configure a host disk-space alert when `/` or `/var/lib/docker` exceeds `80%` utilization.
- Configure external uptime monitoring on `GET https://${API_DOMAIN}/v1/health` (expect HTTP `200` and `"status":"ok"`).

### Rollback

1. Check out the previous known-good release tag.
2. Rebuild and restart `api`:
   ```bash
   docker compose -f infra/docker-compose.prod.yml --env-file .env up -d --build api
   ```
3. If a schema change caused regression, restore from the pre-deploy backup snapshot using the Backup & Restore Drill SOP below.

---

## 2. Backup & Restore Drill

### Automated Nightly Backup

Schedule `infra/scripts/backup.sh` via root/ops cron (e.g., 02:00 IST / `30 20 * * *` UTC):

```cron
30 20 * * * BACKUP_DIR=/var/backups/pariseva RETENTION_DAYS=14 /opt/pariseva/infra/scripts/backup.sh >> /var/log/pariseva-backup.log 2>&1
```

What `backup.sh` performs:

1. Runs `pg_dump -Fc -Z 9` against `postgres` to produce `pariseva-db-<timestamp>.dump`.
2. Verifies dump readability via `pg_restore --list`.
3. Archives `/app/apps/api/uploads` from `api` into `pariseva-uploads-<timestamp>.tar.gz` and verifies `tar -tzf`.
4. Writes `SHA256SUMS`, updates `latest` symlink, optionally `rsync`s to `REMOTE_BACKUP_TARGET` (off-machine copy), and prunes snapshots older than `RETENTION_DAYS`.

### Clean Restore Verification Drill (Weekly / Pre-Release)

Run `infra/scripts/restore-test.sh` to validate the latest snapshot inside an isolated ephemeral PostgreSQL 16 container and temporary filesystem directory:

```bash
./infra/scripts/restore-test.sh /var/backups/pariseva/latest
```

Confirm output reports `PASS: Clean restore verification succeeded`, non-zero public tables, expected row counts, and extracted upload file count.

### Full Production Recovery

1. Stop `api` to prevent writes during restore:
   ```bash
   docker compose -f infra/docker-compose.prod.yml stop api
   ```
2. Restore PostgreSQL dump from target snapshot:
   ```bash
   docker compose -f infra/docker-compose.prod.yml exec -T postgres pg_restore \
     --clean --if-exists --no-owner --no-privileges \
     -U "${POSTGRES_USER:-pariseva}" -d "${POSTGRES_DB:-pariseva}" \
     < /var/backups/pariseva/latest/pariseva-db-*.dump
   ```
3. Restore `uploads/` into the `api` container volume and start `api`:
   ```bash
   docker compose -f infra/docker-compose.prod.yml start api
   docker compose -f infra/docker-compose.prod.yml exec -T api tar -xzf - -C /app/apps/api \
     < /var/backups/pariseva/latest/pariseva-uploads-*.tar.gz
   ```
4. Verify `/v1/health` and spot-check recent bookings and uploaded documents in the Admin Portal.

---

## 3. SOS Alert Response SOP

**Target SLA:** Acknowledge within **2 minutes**; voice contact attempt within **3 minutes**.

1. **Triage & Alert Pickup**
   - Operations/Support agent monitors the Admin Portal SOS alert queue (`sos_alerts`) and real-time alert notifications.
   - Open the alert immediately to inspect: triggering user (customer or provider), active booking ID/code, timestamp, and latest GPS coordinates (`location_pings`).
2. **Immediate Voice Contact**
   - Call the person who triggered the SOS first using the registered phone number.
   - If unreachable after 2 attempts within 2 minutes, call the counterparty on the same booking (provider or customer) and any emergency contact on file.
3. **Emergency Escalation**
   - If there is active physical danger, medical emergency, or threat of violence:
     - Keep the caller on the line if possible.
     - Contact local emergency services (**112** in India) immediately and share the latest GPS coordinates, address from the booking, and involved parties' details.
     - Escalate immediately to the Operations Lead / On-Call Manager.
4. **Containment & Platform Action**
   - Pause/cancel the active job in Admin Operations if unsafe to continue.
   - If a provider is implicated in misconduct or safety violation, immediately suspend the provider account pending investigation and preserve all audit logs, job events, and location pings.
5. **Documentation & Closure**
   - Record call timestamps, summary of findings, emergency reference number (if any), and resolution notes on the SOS alert and linked support ticket before marking resolved.

---

## 4. Support & Refund SOPs

### A. Support Ticket Handling

1. **Queue Prioritization:**
   - **P1 (Urgent / Safety / Ongoing job issue):** Response < 15 minutes.
   - **P2 (Completed job quality / payment mismatch / invoice issue):** Response < 4 hours.
   - **P3 (General inquiry / feedback / account help):** Response < 24 hours.
2. **Verification:** Review booking timeline (`job_events`), start/end OTP logs, customer-approved `booking_extras`, before/after photos, and payment collection confirmation (`payments`) before taking action.
3. **Resolution Paths:**
   - **Re-service:** For valid service quality defects reported within the re-service window, create a re-service booking and assign a vetted alternate provider.
   - **Provider Coaching / Penalty / Suspension:** For verified no-shows, lateness, or conduct issues, record the penalty or warning/suspension action with reason code via Admin Operations.
   - **Close with Audit Trail:** Post customer-facing reply, attach internal notes, and transition ticket `open -> in_progress -> resolved -> closed`.

### B. Manual Refunds & Cash Adjustments

1. **Eligibility Check:**
   - Verify cancellation policy window (free cancellation vs. late-cancellation fee) or verified service failure/overcharge.
   - Confirm whether payment was collected via cash/UPI to the provider or recorded on the booking ledger.
2. **Approval & Execution:**
   - Support agents prepare the refund/credit request with booking ID, ticket ID, exact amount (in paise/INR), and mandatory reason.
   - Finance / Operations Admin executes the manual refund or credit record in the Admin Portal (`refunds` + balancing `ledger_entries`).
   - For UPI/bank refunds to customers, record the bank/UTR transfer reference in the refund record and verify it reconciles during the weekly payout/settlement run.
3. **Customer Confirmation:**
   - Notify the customer via ticket update/push notification with the refund amount, transfer reference (if applicable), and expected bank credit timeline (2–5 business days).

### C. DPDP Act Data Requests (Export & Account Deletion)

- **Data Export:** Verify user identity (authenticated session / OTP), trigger account export, and ensure only the requesting user receives the export bundle.
- **Account Deletion:** Confirm no open/in-progress bookings or unsettled financial disputes; anonymize/delete personal data per retention policy while retaining mandatory GST invoice & balanced financial ledger records required by law.
