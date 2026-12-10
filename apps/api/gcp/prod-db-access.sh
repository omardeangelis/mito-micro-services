#!/bin/sh
# Da' a mito-crm-prod l'accesso a Cloud SQL (M3), una volta, prima del primo
# deploy-prod.sh sul database:
#   sh apps/api/gcp/prod-db-access.sh <istanza-cloud-sql>
# - roles/cloudsql.client al service account del servizio, con la condizione
#   sull'istanza di prod: nessun ruolo sul resto del progetto;
# - lettura del secret con la password di mito_app, solo a quel service
#   account (create-prod-db-user.mjs lo crea senza lettori).
# L'istanza e' da definire: senza argomento lo script si ferma.
# Rilanciarlo non cambia nulla
set -e
P=mito-crm
INSTANCE=$1
if [ -z "$INSTANCE" ]; then
  echo "Uso: sh apps/api/gcp/prod-db-access.sh <istanza-cloud-sql>" >&2
  exit 1
fi
case "$INSTANCE" in
  *[!a-z0-9-]*|-*) echo "Nome istanza non valido: $INSTANCE" >&2; exit 1 ;;
esac
SA=mito-crm-prod@$P.iam.gserviceaccount.com
gcloud projects add-iam-policy-binding $P \
  --member=serviceAccount:$SA --role=roles/cloudsql.client \
  --condition="expression=resource.name == \"projects/$P/instances/$INSTANCE\" && resource.type == \"sqladmin.googleapis.com/Instance\",title=mito-crm-prod-only" \
  --quiet >/dev/null
gcloud secrets add-iam-policy-binding PROD_CLOUDSQL_MITO_APP_PASSWORD \
  --project=$P --member=serviceAccount:$SA \
  --role=roles/secretmanager.secretAccessor --condition=None --quiet >/dev/null
echo "Fatto: deploy-prod.sh puo' puntare mito-crm-prod a Cloud SQL ($INSTANCE)"
