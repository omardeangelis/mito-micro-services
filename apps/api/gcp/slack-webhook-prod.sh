#!/bin/sh
# Collega i report dei cron di mito-crm-prod a #mito-cron-prod (M7). Da
# lanciare quando l'Incoming Webhook di Slack esiste, e di nuovo per sostituirlo:
#   sh apps/api/gcp/slack-webhook-prod.sh
# Chiede l'URL senza eco, cosi' resta fuori da cronologia e repo. Lo salva nel
# secret PROD_CRON_SLACK_WEBHOOK_URL (leggibile solo dal service account di
# prod) e lo da' al servizio come CRON_SLACK_WEBHOOK_URL con una revisione
# nuova, tenendo gli altri secret. deploy-prod.sh passa lo stesso secret a
# ogni deploy. Il servizio mito-crm-prod deve esistere (setup-prod.sh).
set -e
P=mito-crm
R=europe-west3
SA=mito-crm-prod@$P.iam.gserviceaccount.com
SECRET=PROD_CRON_SLACK_WEBHOOK_URL

printf "URL del webhook di #mito-cron-prod: "
stty -echo 2>/dev/null || true
read -r WEBHOOK || [ -n "$WEBHOOK" ]
stty echo 2>/dev/null || true
echo
case "$WEBHOOK" in
  https://hooks.slack.com/services/*) ;;
  *) echo "Non e' un URL di Incoming Webhook di Slack (https://hooks.slack.com/services/...)" >&2; exit 1 ;;
esac

if ! gcloud secrets describe $SECRET --project=$P >/dev/null 2>&1; then
  gcloud secrets create $SECRET --project=$P \
    --replication-policy=user-managed --locations=$R --labels=env=prod
fi
gcloud secrets add-iam-policy-binding $SECRET --project=$P \
  --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor \
  --condition=None --quiet >/dev/null
printf %s "$WEBHOOK" | gcloud secrets versions add $SECRET --project=$P --data-file=-

gcloud run services update mito-crm-prod --project=$P --region=$R \
  --update-secrets=CRON_SLACK_WEBHOOK_URL=$SECRET:latest --quiet
echo "Fatto: il prossimo cron di prod posta il report su #mito-cron-prod"
