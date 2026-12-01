#!/usr/bin/env bash
# Deploiement de l'infrastructure HelpDesk Cloud (piles CloudFormation, dans l'ordre des dependances).
# Prerequis : identifiants AWS Academy temporaires charges (voir README), aws cli installe.
#
# Variables optionnelles :
#   NAT_MODE=regional|zonal      acces sortant : NAT regional (defaut) ou plan B zonal si le Lab refuse le regional
#   EXTRA_ENDPOINTS=true|false   endpoints Secrets Manager / logs / monitoring en plus du socle SSM
#                                (defaut false : 0,01 USD/h chacun et par AZ)
#   AWS_REGION, PROJECT_NAME
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
NAT_MODE="${NAT_MODE:-regional}"
EXTRA_ENDPOINTS="${EXTRA_ENDPOINTS:-false}"
INFRA_DIR="$(cd "$(dirname "$0")/../infra" && pwd)"

# Prefix list geree de CloudFront (entree de l'ALB public).
# Vide si introuvable : aucune regle d'entree publique n'est alors creee (jamais de 0.0.0.0/0).
CF_PL="$(aws ec2 describe-managed-prefix-lists --region "$REGION" \
  --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing \
  --query 'PrefixLists[0].PrefixListId' --output text 2>/dev/null || true)"
[ "$CF_PL" = "None" ] && CF_PL=""

deploy() {
  local name="$1" template="$2"; shift 2
  echo ">>> Pile ${PROJECT}-${name}"
  aws cloudformation deploy \
    --region "$REGION" \
    --stack-name "${PROJECT}-${name}" \
    --template-file "${INFRA_DIR}/${template}" \
    --no-fail-on-empty-changeset \
    --tags Project="$PROJECT" \
    --parameter-overrides ProjectName="$PROJECT" "$@"
}

# Ordre : reseau -> NACL -> security groups -> endpoints -> calcul
deploy network   network.yaml   NatMode="$NAT_MODE"
deploy nacl      nacl.yaml      NatMode="$NAT_MODE"
deploy security  security.yaml  CloudFrontPrefixListId="$CF_PL"
deploy endpoints endpoints.yaml EnableExtraEndpoints="$EXTRA_ENDPOINTS"
deploy compute   compute.yaml

echo
echo "=== Deploiement termine ==="
aws cloudformation describe-stacks --region "$REGION" --stack-name "${PROJECT}-compute" \
  --query "Stacks[0].Outputs[].[OutputKey,OutputValue]" --output text
echo "(attendre ~2 min que le User Data installe Node.js ; puis ouvrir une session SSM et faire curl localhost:3001/health et /egress)"
echo "RAPPEL : ~0,17 USD/h tant que les piles existent -> lancer ./scripts/destroy.sh en fin de seance."
