#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
NAT_MODE="${NAT_MODE:-zonal}"
EXTRA_ENDPOINTS="${EXTRA_ENDPOINTS:-true}"
DEPLOY_COMPUTE="${DEPLOY_COMPUTE:-false}"
ACM_CERT_ARN="${ACM_CERT_ARN:-}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@helpdesk.local}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
INFRA_DIR="${ROOT_DIR}/infra"

if [[ "${CONFIRM_DEPLOY:-}" != "YES" ]]; then
  echo "Ce déploiement crée des ressources payantes (2 NAT Gateways, ALB, EC2 ASG, RDS Multi-AZ, VPC Endpoints)."
  echo "Après vérification du budget/quotas, relancez avec CONFIRM_DEPLOY=YES."
  exit 2
fi

deploy() {
  local name="$1" template="$2"; shift 2
  local stack="${PROJECT}-${name}"
  local status
  status="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$stack" --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)"
  if [[ "$status" == "ROLLBACK_COMPLETE" ]]; then
    echo ">>> Suppression préalable de la pile ${stack} (ROLLBACK_COMPLETE)"
    aws cloudformation delete-stack --region "$REGION" --stack-name "$stack"
    aws cloudformation wait stack-delete-complete --region "$REGION" --stack-name "$stack"
  fi
  echo ">>> Déploiement de la pile ${stack} (${template})"
  aws cloudformation deploy \
    --region "$REGION" \
    --stack-name "$stack" \
    --template-file "${INFRA_DIR}/${template}" \
    --no-fail-on-empty-changeset \
    --tags Project="$PROJECT" \
    --parameter-overrides ProjectName="$PROJECT" "$@"
}

deploy network network.yaml NatMode="$NAT_MODE"
deploy nacl nacl.yaml NatMode="$NAT_MODE"
deploy security security.yaml CloudFrontPrefixListId=""
deploy endpoints endpoints.yaml EnableExtraEndpoints="$EXTRA_ENDPOINTS"

if [[ "$DEPLOY_COMPUTE" == "true" ]]; then
  deploy compute compute.yaml
fi

deploy l5-data l5-data.yaml AdminEmail="$ADMIN_EMAIL"

ARTIFACTS_BUCKET="$(aws cloudformation describe-stacks \
  --region "$REGION" \
  --stack-name "${PROJECT}-l5-data" \
  --query "Stacks[0].Outputs[?OutputKey=='DeployArtifactsBucketName'].OutputValue" \
  --output text)"

if [[ -z "$ARTIFACTS_BUCKET" || "$ARTIFACTS_BUCKET" == "None" ]]; then
  echo "Erreur : impossible de récupérer DeployArtifactsBucketName depuis ${PROJECT}-l5-data." >&2
  exit 1
fi

RELEASE_TS="$(date +%Y%m%d-%H%M%S)"
ARCHIVE_PATH="/tmp/${PROJECT}-app-${RELEASE_TS}.tar.gz"
ARTIFACT_KEY="releases/${PROJECT}-app-${RELEASE_TS}.tar.gz"

echo ">>> Empaquetage du code applicatif vers s3://${ARTIFACTS_BUCKET}/${ARTIFACT_KEY}"
tar -czf "$ARCHIVE_PATH" \
  -C "$ROOT_DIR" \
  --exclude="node_modules" \
  --exclude=".next" \
  --exclude="dist" \
  --exclude="uploads" \
  --exclude=".env" \
  --exclude="*.sqlite" \
  --exclude="*.tsbuildinfo" \
  app

aws s3 cp "$ARCHIVE_PATH" "s3://${ARTIFACTS_BUCKET}/${ARTIFACT_KEY}" --region "$REGION"
rm -f "$ARCHIVE_PATH"

deploy l4-application l4-application.yaml \
  AcmCertificateArn="$ACM_CERT_ARN" \
  AppArtifactBucket="$ARTIFACTS_BUCKET" \
  AppArtifactKey="$ARTIFACT_KEY"

echo ">>> Déploiement CloudFormation terminé."
echo "--- Sorties ${PROJECT}-l5-data ---"
aws cloudformation describe-stacks \
  --region "$REGION" \
  --stack-name "${PROJECT}-l5-data" \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' \
  --output table

echo "--- Sorties ${PROJECT}-l4-application ---"
aws cloudformation describe-stacks \
  --region "$REGION" \
  --stack-name "${PROJECT}-l4-application" \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' \
  --output table
