#!/bin/sh
# Lets GitHub Actions deploy mito-crm-prod, once, before the first run of the
# prod deploy workflow (deploy-production.yaml), after setup-prod.sh (the
# service mito-crm-prod and its service account) and with `gh` signed in as an
# admin of the repository:
#   PROD_DB_REVIEWERS="<login> <login>" sh apps/api/gcp/setup-ci-deploy-prod.sh
# PROD_DB_REVIEWERS is required: the GitHub logins that approve prod's
# migrations (environment production-db). Nobody is assumed.
# As setup-ci-deploy.sh does for staging:
# - The GitHub environments: production (the deploy jobs, only from main) and
#   production-db (the approval of the migrations, only from main, with the
#   reviewers above, self-review allowed as on staging-db). Created or
#   updated: a second run changes nothing there.
# - Workload Identity Federation in a pool of its own, github-prod, whose only
#   provider accepts tokens of jobs of this repository (by its numeric id) on
#   main. Not the pool github of staging: a binding to a subject holds for
#   every provider of its pool, so a token through staging's provider (dev)
#   could otherwise become the deployer of prod. The service account
#   mito-crm-deployer-prod takes only the subject of the environment
#   production. No JSON key.
# - Prod's own image repository, mito-crm-prod: the deployer of prod writes
#   there only, staging's deployer never does.
# - mito-crm-deployer-prod gets roles on prod's resources only: push to that
#   repository, deploy the service mito-crm-prod and run the migrations job
#   as mito-crm-prod (actAs). No project-wide role, no access to the secrets:
#   the service account of prod reads them at runtime.
# - The migrations job mito-crm-prod-migrate, with Google's sample image: the
#   workflow gives it the image and the settings of each deploy (deploy-prod.sh).
# Then the values the workflow needs are printed: set them as variables and
# secrets of the GitHub environment production. The backup before the
# migrations is setup-deploy-backup-prod.sh, after this.
# The GCP part stops at the first resource that already exists.
set -e
P=mito-crm
R=europe-west3
# The id of omardeangelis/mito-micro-services (GET /repos/omardeangelis/mito-micro-services)
REPO_ID=1268249182
REPO=omardeangelis/mito-micro-services
SERVICE=mito-crm-prod
DEPLOYER=mito-crm-deployer-prod@$P.iam.gserviceaccount.com
RUNTIME=mito-crm-prod@$P.iam.gserviceaccount.com

if [ -z "$PROD_DB_REVIEWERS" ]; then
  echo "Set PROD_DB_REVIEWERS to the GitHub logins that approve prod's migrations, e.g. PROD_DB_REVIEWERS=\"<login> <login>\"" >&2
  exit 1
fi
if [ "$(gh api "repos/$REPO" --jq .id)" != "$REPO_ID" ]; then
  echo "gh doesn't see $REPO with id $REPO_ID: sign in with gh auth login" >&2
  exit 1
fi
REVIEWERS=""
for login in $PROD_DB_REVIEWERS; do
  if ! id=$(gh api "users/$login" --jq .id); then
    echo "Not a GitHub user: $login" >&2
    exit 1
  fi
  REVIEWERS="$REVIEWERS${REVIEWERS:+,}{\"type\":\"User\",\"id\":$id}"
done
if ! gcloud run services describe $SERVICE --project=$P --region=$R \
  --format='value(metadata.name)' >/dev/null; then
  echo "The service $SERVICE doesn't exist: run setup-prod.sh first" >&2
  exit 1
fi
if ! gcloud iam service-accounts describe $RUNTIME --project=$P >/dev/null; then
  echo "The service account $RUNTIME doesn't exist: run setup-prod.sh first" >&2
  exit 1
fi
NUMBER=$(gcloud projects describe $P --format='value(projectNumber)')

# The GitHub environments, each limited to the branch main: GitHub refuses a
# job of another branch, before the WIF provider does
environment() {
  name=$1
  shift
  gh api -X PUT "repos/$REPO/environments/$name" --input - >/dev/null <<JSON
{
  "deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}
  $*
}
JSON
  if [ "$(gh api "repos/$REPO/environments/$name/deployment-branch-policies" \
    --jq '[.branch_policies[] | select(.name == "main" and .type == "branch")] | length')" = 0 ]; then
    gh api -X POST "repos/$REPO/environments/$name/deployment-branch-policies" \
      -f name=main -f type=branch >/dev/null
  fi
  others=$(gh api "repos/$REPO/environments/$name/deployment-branch-policies" \
    --jq '[.branch_policies[] | select(.name != "main" or .type != "branch") | .name] | join(" ")')
  if [ -n "$others" ]; then
    echo "The environment $name lets in more than main: remove $others (Settings > Environments > $name)" >&2
    exit 1
  fi
  echo "GitHub environment $name: only main"
}
environment production
# No wait timer: the approval waits for a person, up to GitHub's 30 days
environment production-db ", \"reviewers\": [$REVIEWERS], \"prevent_self_review\": false, \"wait_timer\": 0"

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com \
  --project=$P

# The identity pool of prod's deploys, with one provider: jobs of this
# repository on main
gcloud iam workload-identity-pools create github-prod --project=$P \
  --location=global --display-name="GitHub Actions, prod"
gcloud iam workload-identity-pools providers create-oidc mito-crm-prod \
  --project=$P --location=global --workload-identity-pool=github-prod \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping='google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.ref=assertion.ref' \
  --attribute-condition="assertion.repository_id == '$REPO_ID' && assertion.ref == 'refs/heads/main'"

gcloud iam service-accounts create mito-crm-deployer-prod --project=$P \
  --display-name="Deploy of mito-crm-prod from GitHub Actions"
# Only a job in the environment production may become it: its token's subject
# is repo:<repository>:environment:production, and the environment lets only
# main in
gcloud iam service-accounts add-iam-policy-binding $DEPLOYER --project=$P \
  --role=roles/iam.workloadIdentityUser \
  --member="principal://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/github-prod/subject/repo:$REPO:environment:production" \
  --condition=None >/dev/null

# Prod's images. More than staging keeps: a rollback to an older revision
# (update-traffic) needs its image, so the last 20 stay, and the others go
# only after 90 days
gcloud artifacts repositories create mito-crm-prod --project=$P \
  --location=$R --repository-format=docker \
  --description="Images of mito-crm-prod, pushed by the deploy workflow"
CLEANUP=$(mktemp)
trap 'rm -f "$CLEANUP"' EXIT
cat > "$CLEANUP" <<'POLICY'
[
  {"name": "keep-last-20", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 20}},
  {"name": "delete-old", "action": {"type": "Delete"}, "condition": {"olderThan": "90d"}}
]
POLICY
gcloud artifacts repositories set-cleanup-policies mito-crm-prod \
  --project=$P --location=$R --policy="$CLEANUP" --no-dry-run
gcloud artifacts repositories add-iam-policy-binding mito-crm-prod \
  --project=$P --location=$R --member=serviceAccount:$DEPLOYER \
  --role=roles/artifactregistry.writer --condition=None >/dev/null
# build.sh mito-crm-prod, by hand (T-7, T-1), builds there too, with Cloud
# Build's service account
gcloud artifacts repositories add-iam-policy-binding mito-crm-prod \
  --project=$P --location=$R \
  --member=serviceAccount:mito-crm-build@$P.iam.gserviceaccount.com \
  --role=roles/artifactregistry.writer --condition=None >/dev/null

gcloud run services add-iam-policy-binding $SERVICE --project=$P \
  --region=$R --member=serviceAccount:$DEPLOYER --role=roles/run.developer \
  >/dev/null
gcloud iam service-accounts add-iam-policy-binding $RUNTIME --project=$P \
  --member=serviceAccount:$DEPLOYER --role=roles/iam.serviceAccountUser \
  --condition=None >/dev/null

# The migrations job: one task, no retry (a failed migration stops the deploy
# and waits for a person)
gcloud run jobs create mito-crm-prod-migrate --project=$P --region=$R \
  --image=us-docker.pkg.dev/cloudrun/container/job:latest \
  --service-account=$RUNTIME --tasks=1 --max-retries=0 --task-timeout=10m
gcloud run jobs add-iam-policy-binding mito-crm-prod-migrate --project=$P \
  --region=$R --member=serviceAccount:$DEPLOYER --role=roles/run.developer \
  >/dev/null

URL=$(gcloud run services describe $SERVICE --project=$P --region=$R \
  --format='value(status.url)')
echo "Done. Variables of the GitHub environment production:"
echo "  GCP_WORKLOAD_IDENTITY_PROVIDER=projects/$NUMBER/locations/global/workloadIdentityPools/github-prod/providers/mito-crm-prod"
echo "  GCP_DEPLOYER_SERVICE_ACCOUNT=$DEPLOYER"
# Where the Vercel rewrites of the React app send /api: an https origin of
# the service, without a path (apps/web/vercelOutput.ts)
echo "  BACKEND_ORIGIN=$URL"
echo "  VITE_SENTRY_DSN=<the DSN of the Sentry project of prod>"
echo "Secret of the environment production, optional (source maps to Sentry):"
echo "  SENTRY_AUTH_TOKEN"
echo "Then: sh apps/api/gcp/setup-deploy-backup-prod.sh <Cloud SQL instance of prod>"
