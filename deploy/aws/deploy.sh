#!/usr/bin/env bash
# Deploys one environment on the AWS Lightsail server (docs/aws-hosting.md):
#   deploy.sh production   # branch main,      port 5000
#   deploy.sh staging      # branch hardening, port 5100
# GitHub Actions runs it on every push to main or hardening (.github/workflows/deploy-aws.yml).
set -euo pipefail

ENVIRONMENT="${1:?usage: deploy.sh production|staging}"
case "$ENVIRONMENT" in
  production) BRANCH=main; PORT=5000 ;;
  staging) BRANCH=hardening; PORT=5100 ;;
  *) echo "Unknown environment: $ENVIRONMENT" >&2; exit 1 ;;
esac

ROOT=/srv/e2job
DIR="$ROOT/$ENVIRONMENT"
REPO="git@github.com:VivekCoderz/CareerConnect.git"
# The process list comes from the production checkout, so staging gets it before
# hardening has this folder.
ECOSYSTEM="$ROOT/production/deploy/aws/ecosystem.config.js"

[ -d "$DIR/.git" ] || git clone --branch "$BRANCH" "$REPO" "$DIR"
cd "$DIR"
git fetch --prune origin "$BRANCH"
git reset --hard "origin/$BRANCH"

if [ ! -f server/.env ]; then
  echo "Missing $DIR/server/.env. Copy the environment variables from Render first." >&2
  exit 1
fi

cd server
npm ci --omit=dev --no-audit --no-fund

pm2 startOrReload "$ECOSYSTEM" --only "$ENVIRONMENT-api" --update-env
if [ -f worker.js ]; then
  pm2 startOrReload "$ECOSYSTEM" --only "$ENVIRONMENT-worker" --update-env
fi
pm2 save

# Fail the deploy if the API doesn't come up with a database connection.
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then
    echo "$ENVIRONMENT is up at $(git rev-parse --short HEAD)."
    exit 0
  fi
  sleep 2
done
echo "$ENVIRONMENT did not pass /health within 60 seconds. Check: pm2 logs $ENVIRONMENT-api" >&2
exit 1
