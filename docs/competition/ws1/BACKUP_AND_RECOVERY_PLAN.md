# Backup & recovery plan (Workstream 1, Milestone 1)

**No backup/restore tested here. A backup is not proven until restoration is tested. No production change.**

## Existing
PostgreSQL; Alembic; local `uploads`; `compose` volumes; `deploy/monitoring`; CI. No evidence automated backups/retention/off-site; **not verified.** 

## Plan
- **DB backups** regular `pg_dump`/PITR; encrypted; **off-site**; retention; verify. 
- **Restore** documented; **test restore on copy**; checksums/integrity. 
- **Migrations** `alembic upgrade`; reversible; backup before; CI migration job. 
- **Uploads** durable object storage + backup. 
- **Secrets** secret manager; not in repo/frontend; rotation; `.env` gitignored; not logged. 
- **Env separation** dev/staging/prod; `APP_ENV`. 
- **DR** RPO/RTO; rollback; runbook; container restart; graceful shutdown. 
- **Recovery doc** + tested drill. 

## Honesty
Restoration not tested; no capacity/RPO/RTO claims. 
