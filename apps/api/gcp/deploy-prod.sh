#!/bin/sh
# Deploys an image of apps/api to mito-crm-prod, by digest:
#   sh apps/api/gcp/deploy-prod.sh <image>@sha256:<digest>
# The same interface as deploy-staging.sh, so deploy-production.yaml calls it
# as deploy-staging.yaml calls that one: the image as the argument, and
# BACKUP, COMMIT_SHA, PHASE_FILE, REVISION_FILE and BACKUP_FILE from the
# environment. By hand (brain/chore/runbook-finestra-prod.md, P4, Q5, F6, C2),
# the image is the one build.sh printed for the prod repository.
# The steps are those of deploy-staging.sh:
# 0. with BACKUP=1, an on-demand backup of the Cloud SQL instance, described
#    as "deploy <COMMIT_SHA>", before the migrations;
# 1. the migrations job, with the new image. If it fails the service keeps
#    its revision. A migration only adds (AGENTS.md);
# 2. the new revision without traffic, tagged, its /health checked on the
#    tag's URL, and only then the traffic.
# What changes from staging: no test login (AUTH_TEST_LOGIN) and no
# NEXT_PUBLIC_APP_ENV=staging, so @mito/env sees production with
# VERCEL_ENV=production, and Sentry reports (apps/api/src/instrument.ts);
# the frontend is https://crm.dbmito.it; one instance always on; the PROD_
# secrets, which only the mito-crm-prod service account reads. No Supabase
# keys (storage is GCS) and no SENTRY_AUTH_TOKEN (the build's only), as
# packages/env/src/index.js allows
set -e

# Not decided yet (runbook, "Valori da definire"): the script stops until
# each of these has its value here, in a PR to dev. AUTH_ALLOWED_EMAILS may be
# left empty: in prod no address signs up without being in the database
INSTANCE_NAME=DA_DEFINIRE # the Cloud SQL instance of prod, like mito-crm-staging
URL=DA_DEFINIRE           # the service's URL, like https://mito-crm-staging-869830994359.europe-west3.run.app
BUCKET=DA_DEFINIRE        # the GCS bucket of prod, like mito-crm-staging-storage
SENTRY_DSN=DA_DEFINIRE    # the DSN of the Vercel prod project (NEXT_PUBLIC_SENTRY_DSN)
AUTH_ALLOWED_EMAILS=DA_DEFINIRE
for name in INSTANCE_NAME URL BUCKET SENTRY_DSN AUTH_ALLOWED_EMAILS; do
  eval "value=\$$name"
  if [ "$value" = DA_DEFINIRE ]; then
    echo "deploy-prod.sh: $name is not decided yet: set it at the top of apps/api/gcp/deploy-prod.sh" >&2
    exit 1
  fi
done

IMAGE=${1:?usage: deploy-prod.sh <image>@sha256:<digest>, as build.sh prints it}
case "$IMAGE" in
  europe-west3-docker.pkg.dev/mito-crm/mito-crm-prod/*@sha256:*) ;;
  *) echo "Not an image of prod's repository by digest: $IMAGE" >&2; exit 1 ;;
esac
P=mito-crm
R=europe-west3
SERVICE=mito-crm-prod
JOB=mito-crm-prod-migrate
SERVICE_ACCOUNT=mito-crm-prod@$P.iam.gserviceaccount.com
# better-auth builds callbacks and cookies from BETTER_AUTH_URL: the public
# address of the frontend, which the Vercel rewrites send here
FRONTEND=https://crm.dbmito.it
INSTANCE=$P:$R:$INSTANCE_NAME
S=PROD_
# The database is Cloud SQL, through the Unix socket Cloud Run mounts for the
# instance: user mito_app, database mito, password from its secret
DB_SECRETS=SUPABASE_MITO_PSW=${S}CLOUDSQL_MITO_APP_PASSWORD:latest
DB_ENV=SUPABASE_DB_CONNECTION_STRING=postgres://mito_app@localhost/mito,INSTANCE_UNIX_SOCKET=/cloudsql/$INSTANCE
# The login is Azure only. The SendGrid email link exists only with the test
# login (packages/server/src/betterAuth/config.ts), which prod doesn't have, so
# no SENDGRID_* secrets
LOGIN_SECRETS=$(for name in AZURE_AD_CLIENT_ID AZURE_AD_CLIENT_SECRET \
  AZURE_AD_TENANT_ID BETTER_AUTH_SECRET; do
  printf ,%s=%s%s:latest "$name" "$S" "$name"; done)
# The frontends that share this backend (spec auth-due-frontend): the domain
# only. In a --set-env-vars of its own with ^;^ as the delimiter (gcloud topic
# escaping), with AUTH_ALLOWED_EMAILS, so a comma stays in the value
FRONTEND_HOSTS=${FRONTEND#https://}

# The workflow reads where the deploy stopped, and the revision serving the
# traffic, for its Slack message (send-deploy-report.ts): it sets these files
phase() {
  if [ -n "$PHASE_FILE" ]; then printf %s "$1" > "$PHASE_FILE"; fi
}

# 0. The backup (setup-deploy-backup-prod.sh lets the deployer take it)
if [ "$BACKUP" = 1 ]; then
  phase backup
  gcloud sql backups create --instance="$INSTANCE_NAME" --project=$P \
    --description="deploy ${COMMIT_SHA:?BACKUP=1 needs COMMIT_SHA}"
  BACKUP_ID=$(gcloud sql backups list --instance="$INSTANCE_NAME" --project=$P \
    --filter="description='deploy $COMMIT_SHA'" --sort-by=~windowStartTime \
    --limit=1 --format='value(id)')
  echo "backup $BACKUP_ID"
  if [ -n "$BACKUP_FILE" ]; then printf %s "$BACKUP_ID" > "$BACKUP_FILE"; fi
fi

# 1. The migrations job (setup-ci-deploy-prod.sh creates it), with the
# database only
phase migrazioni
gcloud run jobs update $JOB --project=$P --region=$R \
  --image="$IMAGE" --command=node --args=apps/api/dist/migrate.js \
  --service-account=$SERVICE_ACCOUNT \
  --set-cloudsql-instances="$INSTANCE" \
  --set-secrets=$DB_SECRETS --set-env-vars="$DB_ENV,TZ=UTC" \
  --quiet
gcloud run jobs execute $JOB --project=$P --region=$R --wait

# 2. The service. The crons (apps/api/src/cron) and the Sentry check
# (apps/api/src/sentryCheck.ts) take Cloud Scheduler's OIDC token for this URL
# and service account; the alert cron may take up to 15 minutes, hence the
# timeout. The Slack report reads PROD_CRON_SLACK_WEBHOOK_URL
# (slack-webhook-prod.sh). Storage is the GCS bucket, with the ADC of the
# service account: no Supabase keys (packages/env/src/index.js). The imports go
# through the Cloud Tasks queue of prod, checked on /internal/import/* (D13).
# Sentry: VERCEL_ENV=production and the DSN; SENTRY_AUTH_TOKEN is the build's
# only. One instance always on, so the first request after a quiet night
# doesn't wait for a cold start
IMPORT_ENV=IMPORT_QUEUE=projects/$P/locations/$R/queues/mito-crm-prod-import,IMPORT_OIDC_AUDIENCE=$URL,IMPORT_OIDC_SERVICE_ACCOUNT=mito-crm-import-tasks-prod@$P.iam.gserviceaccount.com
CRON_ENV=CRON_OIDC_AUDIENCE=$URL,CRON_OIDC_SERVICE_ACCOUNT=mito-crm-scheduler-prod@$P.iam.gserviceaccount.com,CRON_REPORT_ENV=prod
# A revision tag starts with a letter: d- and the digest's first 12 characters
phase "revisione Cloud Run"
DIGEST=${IMAGE##*@sha256:}
REVISION_TAG=d-$(printf %s "$DIGEST" | cut -c1-12)
gcloud run deploy $SERVICE --project=$P --region=$R \
  --image="$IMAGE" \
  --service-account=$SERVICE_ACCOUNT \
  --add-cloudsql-instances="$INSTANCE" \
  --set-secrets="$DB_SECRETS$LOGIN_SECRETS,CRON_SLACK_WEBHOOK_URL=${S}CRON_SLACK_WEBHOOK_URL:latest" \
  --set-env-vars="$DB_ENV,VERCEL_ENV=production,NEXT_PUBLIC_SENTRY_DSN=$SENTRY_DSN,BETTER_AUTH_URL=$FRONTEND,TZ=UTC,$CRON_ENV,GCS_BUCKET=$BUCKET,$IMPORT_ENV" \
  "--set-env-vars=^;^AUTH_ALLOWED_EMAILS=$AUTH_ALLOWED_EMAILS;BETTER_AUTH_ALLOWED_HOSTS=$FRONTEND_HOSTS" \
  --timeout=1800 \
  --min-instances=1 \
  --no-traffic --tag="$REVISION_TAG" \
  ${COMMIT_SHA:+--update-labels=deployed-sha=$COMMIT_SHA} \
  --quiet
TAG_URL=$(gcloud run services describe $SERVICE --project=$P \
  --region=$R --format=json | node -e '
    let s = ""
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const t = JSON.parse(s).status.traffic.find((t) => t.tag === process.argv[1])
      if (!t?.url) process.exit(1)
      console.log(t.url)
    })' "$REVISION_TAG")
phase /health
if ! curl -fsS --retry 3 --retry-all-errors -o /dev/null -w "new revision /health %{http_code}\n" "$TAG_URL/health"; then
  echo "The new revision doesn't answer: the traffic stays on the old one" >&2
  exit 1
fi
# --no-traffic leaves the traffic pinned to a revision: back to the latest
phase "revisione Cloud Run"
gcloud run services update-traffic $SERVICE --project=$P --region=$R \
  --to-latest --quiet
gcloud run services update-traffic $SERVICE --project=$P --region=$R \
  --remove-tags="$REVISION_TAG" --quiet
phase /health
curl -fsS -o /dev/null -w "/health %{http_code}\n" "$URL/health"
if [ -n "$REVISION_FILE" ]; then
  gcloud run services describe $SERVICE --project=$P --region=$R \
    --format='value(status.latestReadyRevisionName)' > "$REVISION_FILE"
fi
