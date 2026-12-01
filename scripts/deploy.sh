#!/usr/bin/env bash
set -euo pipefail
REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
NAT_MODE="${NAT_MODE:-regional}"
EXTRA_ENDPOINTS="${EXTRA_ENDPOINTS:-false}"
INFRA_DIR="$(cd "$(dirname "$0")/../infra" && pwd)"

if [[ "${CONFIRM_DEPLOY:-}" != "YES" ]]; then
  echo "Ce déploiement crée des ressources potentiellement payantes (NAT, ALB, CloudFront, EC2, RDS)."
  echo "Après vérification du budget/quotas, relancez avec CONFIRM_DEPLOY=YES."
  exit 2
fi

CF_PL="$(aws ec2 describe-managed-prefix-lists --region "$REGION" --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing --query 'PrefixLists[0].PrefixListId' --output text 2>/dev/null || true)"
[[ "$CF_PL" == "None" ]] && CF_PL=""
deploy() {
  local name="$1" template="$2"; shift 2
  echo ">>> ${PROJECT}-${name}"
  aws cloudformation deploy --region "$REGION" --stack-name "${PROJECT}-${name}" --template-file "${INFRA_DIR}/${template}" --no-fail-on-empty-changeset --tags Project="$PROJECT" --parameter-overrides ProjectName="$PROJECT" "$@"
}
deploy network network.yaml NatMode="$NAT_MODE"
deploy nacl nacl.yaml NatMode="$NAT_MODE"
deploy security security.yaml CloudFrontPrefixListId="$CF_PL"
deploy endpoints endpoints.yaml EnableExtraEndpoints="$EXTRA_ENDPOINTS"
deploy compute compute.yaml
deploy l5-data l5-data.yaml
deploy l4-application l4-application.yaml

echo "Déploiement CloudFormation terminé. Vérifier les sorties et les Target Groups."
aws cloudformation describe-stacks --region "$REGION" --stack-name "${PROJECT}-l4-application" --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output table
