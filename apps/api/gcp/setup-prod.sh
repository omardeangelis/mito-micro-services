#!/bin/sh
# Le risorse GCP di prod (M1 di brain/chore/runbook-finestra-prod.md), sul
# modello di setup-staging.sh. Lo staging ha gia' il progetto, il repository
# delle immagini e il build service account: qui si crea solo cio' che e' di
# prod, tenendolo separato per risorsa (service account, secret, istanza).
#   sh apps/api/gcp/setup-prod.sh <istanza-cloud-sql> <tipo-macchina>
# L'istanza e il tipo non hanno un default: si decidono con le misure dello
# staging (per esempio db-custom-2-7680). Senza uno dei due lo script si
# ferma prima di creare qualsiasi cosa. Si puo' rilanciare: ogni risorsa
# gia' presente si salta (il servizio Cloud Run non viene mai riportato
# all'immagine di esempio, i job dello scheduler restano come sono).
#
# Crea, in ordine:
#   1. il service account mito-crm-prod e il servizio Cloud Run mito-crm-prod
#      (immagine di esempio di Google: il backend arriva con deploy-prod.sh);
#   2. i secret PROD_* con i loro lettori (i valori: vedi sotto);
#   3. lo scheduler mito-crm-scheduler-prod e i 6 job mito-crm-prod-*, tutti
#      in PAUSA (i 5 dei cron e convert-contact-states): si accendono nella
#      finestra (passo F12), mai da qui;
#   4. l'istanza Cloud SQL, HA regionale, PITR, protezione dalla cancellazione.
# L'URL del servizio non si inventa: si legge dal servizio appena creato e
# si stampa, perche' e' l'audience OIDC dei job (e di CRON_OIDC_* nel deploy).
#
# Poi, a mano e in questo ordine:
#   node apps/api/gcp/create-prod-db-user.mjs <istanza>
#   sh apps/api/gcp/prod-db-access.sh <istanza>
#   sh apps/api/gcp/login-prod.sh [--sendgrid]
#   sh apps/api/gcp/storage-prod.sh <bucket>
#   sh apps/api/gcp/setup-import-queue.sh prod
#   sh apps/api/gcp/slack-webhook-prod.sh
# I valori dei 5 secret PROD_SUPABASE_* / PROD_NEXT_PUBLIC_SUPABASE_URL /
# PROD_NEXTAUTH_SECRET non li carica nessuno script di prod: come per lo
# staging (load-staging-secrets.mjs) li scrive Leonardo.
set -e
P=mito-crm
R=europe-west3

INSTANCE=$1
TIER=$2
if [ -z "$INSTANCE" ] || [ -z "$TIER" ]; then
  echo "Uso: sh apps/api/gcp/setup-prod.sh <istanza-cloud-sql> <tipo-macchina>" >&2
  echo "Manca l'istanza o il tipo: sono da definire (runbook, Valori da definire)." >&2
  exit 1
fi
case "$INSTANCE" in
  *[!a-z0-9-]*|-*) echo "Nome istanza non valido: $INSTANCE (minuscole, cifre, trattini)" >&2; exit 1 ;;
esac
if [ "$INSTANCE" = mito-crm-staging ]; then
  echo "mito-crm-staging e' l'istanza dello staging" >&2
  exit 1
fi
# Spazio iniziale dell'istanza: come lo staging, cresce da solo
STORAGE_GB=${STORAGE_GB:-10}

gcloud services enable run.googleapis.com iam.googleapis.com \
  secretmanager.googleapis.com cloudscheduler.googleapis.com \
  sqladmin.googleapis.com --project=$P

# Il servizio, pubblico come quello dello staging: le rewrite di Vercel non
# mandano token e il cookie di sessione protegge l'API. min-instances lo
# decide deploy-prod.sh
SA=mito-crm-prod@$P.iam.gserviceaccount.com
if ! gcloud iam service-accounts describe $SA --project=$P >/dev/null 2>&1; then
  gcloud iam service-accounts create mito-crm-prod --project=$P
fi
if ! gcloud run services describe mito-crm-prod --project=$P --region=$R >/dev/null 2>&1; then
  gcloud run deploy mito-crm-prod --project=$P --region=$R \
    --image=us-docker.pkg.dev/cloudrun/container/hello --service-account=$SA \
    --no-invoker-iam-check --ingress=all --max-instances=2 --cpu=1 \
    --memory=512Mi --cpu-boost --quiet
fi
URL=$(gcloud run services describe mito-crm-prod --project=$P --region=$R \
  --format='value(status.url)')
if [ -z "$URL" ]; then
  echo "URL del servizio non trovato" >&2
  exit 1
fi

# I secret, solo nella regione, leggibili solo dal suo service account. I
# secret del login, dello storage, della coda e di Slack li creano i loro script
for name in SUPABASE_DB_CONNECTION_STRING SUPABASE_MITO_PSW SUPABASE_KEY \
  NEXT_PUBLIC_SUPABASE_URL NEXTAUTH_SECRET; do
  if ! gcloud secrets describe PROD_$name --project=$P >/dev/null 2>&1; then
    gcloud secrets create PROD_$name --project=$P \
      --replication-policy=user-managed --locations=$R --labels=env=prod
  fi
  gcloud secrets add-iam-policy-binding PROD_$name --project=$P \
    --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor \
    --condition=None --quiet >/dev/null
done

# I cron: stesse ore UTC dello staging, tutti i job creati in pausa (e solo
# alla creazione: un job gia' acceso non si rimette in pausa). Nessun ruolo
# al service account: il servizio e' pubblico e il token e' il controllo
SCHED=mito-crm-scheduler-prod@$P.iam.gserviceaccount.com
if ! gcloud iam service-accounts describe $SCHED --project=$P >/dev/null 2>&1; then
  gcloud iam service-accounts create mito-crm-scheduler-prod --project=$P
fi
create_job() { # nome, cron
  if gcloud scheduler jobs describe mito-crm-prod-$1 --project=$P --location=$R >/dev/null 2>&1; then
    return
  fi
  gcloud scheduler jobs create http mito-crm-prod-$1 --project=$P \
    --location=$R --schedule="$2" --time-zone=Etc/UTC \
    --uri=$URL/internal/cron/$1 --http-method=POST \
    --oidc-service-account-email=$SCHED --oidc-token-audience=$URL \
    --attempt-deadline=30m --max-retry-attempts=0
  gcloud scheduler jobs pause mito-crm-prod-$1 --project=$P --location=$R
}
for job in "priority|17 23 * * *" "alert|47 23 * * *" \
  "update|17 0 * * *" "delete-export|47 0 * * *" \
  "cleanup-task-event-log|17 1 * * *"; do
  create_job "${job%%|*}" "${job#*|}"
done
# La conversione degli stati (esiti-richiami-stati D11): nessun orario (il
# 1 gennaio e' un segnaposto), resta in pausa e si lancia a mano
create_job convert-contact-states "0 0 1 1 *"

# Il database: Cloud SQL Enterprise, Postgres 15 come Supabase, HA regionale.
# Backup alle 03:00 UTC, dopo i cron, PITR su 7 giorni di log, IP pubblico
# senza reti autorizzate (entrano solo i connettori Cloud SQL, con certificato
# client). Il database e l'utente mito_app: create-prod-db-user.mjs
if ! gcloud sql instances describe $INSTANCE --project=$P >/dev/null 2>&1; then
  gcloud sql instances create $INSTANCE --project=$P --region=$R \
    --database-version=POSTGRES_15 --edition=ENTERPRISE --tier=$TIER \
    --availability-type=REGIONAL --storage-type=SSD --storage-size=$STORAGE_GB \
    --storage-auto-increase --backup-start-time=03:00 \
    --enable-point-in-time-recovery --retained-backups-count=7 \
    --retained-transaction-log-days=7 --deletion-protection \
    --ssl-mode=TRUSTED_CLIENT_CERTIFICATE_REQUIRED \
    --maintenance-window-day=SUN --maintenance-window-hour=4
fi

echo "Fatto. Servizio mito-crm-prod: $URL"
echo "Istanza $INSTANCE ($TIER, REGIONAL). I 6 job mito-crm-prod-* sono in pausa."
echo "Prossimo passo: node apps/api/gcp/create-prod-db-user.mjs $INSTANCE"
