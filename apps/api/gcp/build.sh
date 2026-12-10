#!/bin/sh
# Builds the image of api/ with Cloud Build from the current commit:
#   sh apps/api/gcp/build.sh                    (from the repo root: staging)
#   sh apps/api/gcp/build.sh mito-crm-prod      (prod's repository)
# The argument is the image repository, mito-crm-staging (the default) or
# mito-crm-prod: each deploy script takes only images of its own repository
# (setup-ci-deploy.sh and setup-ci-deploy-prod.sh create them).
# The tag is the commit, so the tree must have no changes. It stops if an env
# file other than .env.example would be uploaded (.gcloudignore keeps them out)
set -e
REPOSITORY=${1:-mito-crm-staging}
case "$REPOSITORY" in
  mito-crm-staging) DEPLOY=deploy-staging.sh ;;
  mito-crm-prod) DEPLOY=deploy-prod.sh ;;
  *) echo "Unknown repository $REPOSITORY: mito-crm-staging or mito-crm-prod" >&2; exit 1 ;;
esac
cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Commit or set aside your changes first: the tag is the commit" >&2
  exit 1
fi
# What apps/api/Dockerfile copies: an untracked file there would go in the image too
if [ -n "$(git status --porcelain -- apps/api src packages package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json)" ]; then
  echo "Commit or remove the untracked files in apps/api/, src/ or packages/: the tag is the commit" >&2
  exit 1
fi
if gcloud meta list-files-for-upload . | grep -E '(^|/)\.env' | grep -vx '.env.example' >&2; then
  echo "Stopped: these env files would be uploaded" >&2
  exit 1
fi
TAG=$(git rev-parse HEAD)
# The same image the deploy workflows push (deploy-staging.yaml,
# deploy-production.yaml)
IMAGE=europe-west3-docker.pkg.dev/mito-crm/$REPOSITORY/mito-api
gcloud builds submit . --project=mito-crm --region=europe-west3 \
  --config=apps/api/gcp/cloudbuild.yaml \
  --substitutions=_IMAGE=$IMAGE:$TAG \
  --gcs-source-staging-dir=gs://mito-crm-build-source/source
DIGEST=$(gcloud artifacts docker images describe "$IMAGE:$TAG" \
  --format='value(image_summary.digest)')
echo "Image $IMAGE:$TAG. Deploy it with:"
echo "  sh apps/api/gcp/$DEPLOY $IMAGE@$DIGEST"
