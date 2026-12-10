#!/bin/sh
# Il bucket GCS di prod (M5), sul modello di storage-staging.sh. Una volta,
# da una shell con gcloud acceduto:
#   sh apps/api/gcp/storage-prod.sh <bucket>
# Il nome e' da definire (sul modello di mito-crm-staging-storage): senza
# argomento lo script si ferma. Un secondo giro si ferma al bucket, che c'e'
# gia'. Il backend lo usa quando GCS_BUCKET e' impostato.
set -e
P=mito-crm
R=europe-west3
BUCKET=$1
if [ -z "$BUCKET" ]; then
  echo "Uso: sh apps/api/gcp/storage-prod.sh <bucket>" >&2
  exit 1
fi
SA=mito-crm-prod@$P.iam.gserviceaccount.com
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# Privato: niente ACL (UBLA) e niente accesso pubblico, qualunque cosa dica IAM
gcloud storage buckets create gs://$BUCKET --project=$P --location=$R \
  --uniform-bucket-level-access
gcloud storage buckets update gs://$BUCKET --public-access-prevention \
  --update-labels=env=prod

# Il browser carica con un URL firmato (PUT) e scarica con uno (GET): solo il
# dominio di prod, niente localhost
cat > "$TMP/cors.json" <<'JSON'
[{"origin":["https://crm.dbmito.it"],
  "method":["GET","PUT"],
  "responseHeader":["Content-Type","Content-Disposition"],
  "maxAgeSeconds":3600}]
JSON
gcloud storage buckets update gs://$BUCKET --cors-file="$TMP/cors.json"

# Gli export sono temporanei: oltre al cron di cancellazione, GCS li toglie dopo un giorno
echo '{"rule":[{"action":{"type":"Delete"},"condition":{"age":1,"matchesPrefix":["export/"]}}]}' \
  > "$TMP/lifecycle.json"
gcloud storage buckets update gs://$BUCKET --lifecycle-file="$TMP/lifecycle.json"

# Legge e scrive solo il service account di prod, solo su questo bucket
gcloud storage buckets add-iam-policy-binding gs://$BUCKET \
  --member=serviceAccount:$SA --role=roles/storage.objectAdmin
# Su Cloud Run gli URL si firmano con l'ADC, via signBlob sul service account stesso
gcloud iam service-accounts add-iam-policy-binding $SA --project=$P \
  --member=serviceAccount:$SA --role=roles/iam.serviceAccountTokenCreator
gcloud services enable iamcredentials.googleapis.com --project=$P

echo "Bucket gs://$BUCKET pronto. Il servizio vuole GCS_BUCKET=$BUCKET (deploy-prod.sh)."
