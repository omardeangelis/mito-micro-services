#!/bin/sh
# Lets the deploy of prod back up its database before migrations, once, after
# setup-ci-deploy-prod.sh:
#   sh apps/api/gcp/setup-deploy-backup-prod.sh <Cloud SQL instance of prod>
# The instance is required: its name is not decided yet, and nothing is
# assumed. As setup-deploy-backup.sh for staging, the deployer of prod
# (mito-crm-deployer-prod) gets a role of its own, on that instance only:
# create a backup and read backups and the instance. It can't restore one,
# delete one or change the instance (a restore is a person's job, as in
# RESTORE-STAGING.md). A second run updates the role and adds the binding
# again, which changes nothing.
set -e
P=mito-crm
INSTANCE=$1
if [ -z "$INSTANCE" ]; then
  echo "usage: setup-deploy-backup-prod.sh <Cloud SQL instance of prod>: its name is required" >&2
  exit 1
fi
case "$INSTANCE" in
  mito-crm-staging)
    echo "$INSTANCE is staging's instance: give the instance of prod" >&2
    exit 1 ;;
  *[!a-z0-9-]* | [!a-z]*)
    echo "Not a Cloud SQL instance name (lowercase letters, digits, hyphens): $INSTANCE" >&2
    exit 1 ;;
esac
if ! gcloud sql instances describe "$INSTANCE" --project=$P \
  --format='value(name)' >/dev/null; then
  echo "The instance $INSTANCE doesn't exist in $P: run setup-prod.sh first" >&2
  exit 1
fi
DEPLOYER=mito-crm-deployer-prod@$P.iam.gserviceaccount.com
ROLE=mitoProdBackupCreator
PERMISSIONS=cloudsql.backupRuns.create,cloudsql.backupRuns.get,cloudsql.backupRuns.list,cloudsql.instances.get

if gcloud iam roles describe $ROLE --project=$P >/dev/null 2>&1; then
  gcloud iam roles update $ROLE --project=$P --permissions=$PERMISSIONS --quiet >/dev/null
else
  gcloud iam roles create $ROLE --project=$P \
    --title="Backup of prod's database before migrations" \
    --permissions=$PERMISSIONS --stage=GA
fi
gcloud projects add-iam-policy-binding $P \
  --member=serviceAccount:$DEPLOYER --role=projects/$P/roles/$ROLE \
  --condition="expression=resource.name == \"projects/$P/instances/$INSTANCE\",title=prod-instance-only" \
  >/dev/null
echo "Done: $DEPLOYER can back up $INSTANCE"
