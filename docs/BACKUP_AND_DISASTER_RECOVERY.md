# Pendo — Backup, Schema Versioning & Disaster Recovery Runbook

**Migration Version:** `stage5-v5.0.0`  
**Firebase Project:** `lexical-apex-gqvh5`  
**Firestore Named Database:** `ai-studio-389731fa-e167-47fb-8cea-296d2b765f81`

---

## 1. Recovery Objectives (Target RPO & RTO)

- **Recovery Point Objective (RPO):** `< 1 hour` when Point-in-Time Recovery (PITR) is enabled on Firestore; `24 hours` with daily managed `gcloud firestore export` snapshots.
- **Recovery Time Objective (RTO):** `< 30 minutes` for collection restore or Vercel deployment rollback.

---

## 2. Automated Cloud Firestore Backups (External GCP Commands)

Pendo recommends enabling **Firestore Point-in-Time Recovery (PITR)** and daily Cloud Storage exports in the GCP Console / CLI using an authorized project owner account:

### Enable Point-in-Time Recovery (PITR)
```bash
gcloud firestore databases update \
  --project=lexical-apex-gqvh5 \
  --database=ai-studio-389731fa-e167-47fb-8cea-296d2b765f81 \
  --enable-pitr
```

### Create Versioned Backup Bucket & Daily Scheduled Export
```bash
# 1. Create dedicated backup bucket with Object Versioning
gcloud storage buckets create gs://pendo-kenya-firestore-backups \
  --project=lexical-apex-gqvh5 \
  --location=europe-west3 \
  --uniform-bucket-level-access

gcloud storage buckets update gs://pendo-kenya-firestore-backups --versioning

# 2. Configure 90-day lifecycle retention rule or daily schedule
gcloud firestore backups schedules create \
  --project=lexical-apex-gqvh5 \
  --database=ai-studio-389731fa-e167-47fb-8cea-296d2b765f81 \
  --recurrence=daily \
  --retention=14d

# 3. Manual on-demand export to GCS
gcloud firestore export gs://pendo-kenya-firestore-backups/manual/$(date +%Y-%m-%d) \
  --project=lexical-apex-gqvh5 \
  --database=ai-studio-389731fa-e167-47fb-8cea-296d2b765f81
```

---

## 3. Firebase Storage Protection (Verification Selfies & Photos)

- Enable Object Versioning on the default Firebase Storage bucket (`gs://lexical-apex-gqvh5.firebasestorage.app`):
  ```bash
  gcloud storage buckets update gs://lexical-apex-gqvh5.firebasestorage.app --versioning
  ```
- Verification selfies stored under `verifications/{userId}/...` must obey strict `retentionExpiresAt` cleanup and owner/admin-only read rules in `storage.rules`.

---

## 4. Schema Versioning & Rules Safety Checks

1. Schema changes are versioned in `firebase-blueprint.json` and guarded by `firestore.rules`.
2. Before deploying any rules or schema update:
   ```bash
   npx eslint firestore.rules
   npx tsx --test firestore.rules.test.ts tests/stage3.test.ts tests/stage5.test.ts
   ```
3. To inspect live collections & backup metadata without exposing any API secrets or private credentials, verified admins can request:
   - `GET /api/admin/backup-manifest` (also accessible via **Admin Dashboard → Automation & Health → Download Backup Manifest**).

---

## 5. Rollback Procedure

1. **Application Rollback (Vercel):** Promote the previous healthy production deployment in Vercel Dashboard (`vercel rollback`).
2. **Firestore Rules Rollback:** Restore `firestore.rules` from the prior Git tag and redeploy via `firebase deploy --only firestore:rules`.
3. **Database Point-in-Time Restore:** Restore critical collections (`users`, `matches`, `blocks`, `reports`, `moderationDecisions`) to a target timestamp or new database using `gcloud firestore import` / PITR clone, verify counts, and swap.
