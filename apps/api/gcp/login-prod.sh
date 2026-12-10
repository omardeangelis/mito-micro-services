#!/bin/sh
# Il login del backend mito-crm-prod (M4), sul modello di login-staging.sh:
# l'app Azure di prod e BETTER_AUTH_SECRET (nuovo, almeno 32 caratteri; va
# solo sul servizio Cloud Run, la prod non ha un'app Next su Vercel). In prod
# il login e' solo Azure: SendGrid si chiede solo con --sendgrid. Una volta,
# prima del primo deploy che li passa, e di nuovo per sostituire un valore:
#   sh apps/api/gcp/login-prod.sh [--sendgrid]
# Con dei nomi come argomenti chiede solo quelli:
#   sh apps/api/gcp/login-prod.sh BETTER_AUTH_SECRET
# Chiede prima tutti i valori, senza eco (restano fuori da cronologia e repo),
# e non scrive nulla se uno e' vuoto. Ognuno va nel secret PROD_<nome>,
# leggibile solo dal service account di prod. Il servizio in esecuzione non
# cambia: deploy-prod.sh li passa dal deploy successivo.
set -e
P=mito-crm
R=europe-west3
SA=mito-crm-prod@$P.iam.gserviceaccount.com
BASE="AZURE_AD_CLIENT_ID AZURE_AD_CLIENT_SECRET AZURE_AD_TENANT_ID
  BETTER_AUTH_SECRET"
SENDGRID="SENDGRID_USERNAME SENDGRID_API_KEY SENDGRID_SERVER SENDGRID_PORT"
ALL="$BASE $SENDGRID"

NAMES=
WITH_SENDGRID=
for arg in "$@"; do
  if [ "$arg" = --sendgrid ]; then
    WITH_SENDGRID=1
  else
    NAMES="$NAMES $arg"
  fi
done
if [ -z "$NAMES" ]; then
  NAMES=$BASE
  [ -n "$WITH_SENDGRID" ] && NAMES="$BASE $SENDGRID"
fi
for name in $NAMES; do
  case " $(echo $ALL) " in
    *" $name "*) ;;
    *) echo "Non e' una variabile di login: $name (una di: $(echo $ALL))" >&2; exit 1 ;;
  esac
done

for name in $NAMES; do
  printf "%s di prod: " "$name"
  stty -echo 2>/dev/null || true
  read -r value || [ -n "$value" ]
  stty echo 2>/dev/null || true
  echo
  if [ -z "$value" ]; then
    echo "$name e' vuoto: non scrivo nulla" >&2
    exit 1
  fi
  # better-auth rifiuta un segreto piu' corto (packages/server/src/betterAuth/index.ts)
  if [ "$name" = BETTER_AUTH_SECRET ] && [ ${#value} -lt 32 ]; then
    echo "$name ha meno di 32 caratteri: non scrivo nulla" >&2
    exit 1
  fi
  # Il nome e' uno di ALL (controllato sopra); il valore si espande soltanto
  eval "value_$name=\$value"
done

for name in $NAMES; do
  secret=PROD_$name
  if ! gcloud secrets describe $secret --project=$P >/dev/null 2>&1; then
    gcloud secrets create $secret --project=$P \
      --replication-policy=user-managed --locations=$R --labels=env=prod
  fi
  gcloud secrets add-iam-policy-binding $secret --project=$P \
    --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor \
    --condition=None --quiet >/dev/null
  eval "printf %s \"\$value_$name\"" |
    gcloud secrets versions add $secret --project=$P --data-file=-
done
echo "Fatto: il prossimo deploy-prod.sh da' al backend il suo login"
