#!/usr/bin/env bash
# Deploie le dashboard CloudWatch "<projet>-operations" (CloudShell / Learner Lab).
# Usage : ./scripts/deploy-dashboard.sh
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
L4="${PROJECT}-l4-application"
DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../infra" && pwd)"

die() { echo "ERREUR: $*" >&2; exit 1; }
res() { aws cloudformation describe-stack-resource --region "$REGION" --stack-name "$L4" \
          --logical-resource-id "$1" --query StackResourceDetail.PhysicalResourceId --output text; }
out() { aws cloudformation describe-stacks --region "$REGION" --stack-name "$L4" \
          --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue | [0]" --output text; }

FE_ASG="$(out FrontendAsgName)"; BE_ASG="$(out BackendAsgName)"
PUB_ALB="$(res PublicAlb)";      INT_ALB="$(res InternalAlb)"
FE_TG="$(res FrontendTargetGroup)"; BE_TG="$(res BackendTargetGroup)"
# ARN -> noms courts attendus par les dimensions CloudWatch
PUB_ALB="${PUB_ALB#*:loadbalancer/}"; INT_ALB="${INT_ALB#*:loadbalancer/}"
FE_TG="${FE_TG##*:}"; BE_TG="${BE_TG##*:}"
[[ -n "$PUB_ALB" && "$PUB_ALB" != "None" ]] || die "Stack $L4 introuvable ou incomplete."

echo "ASG : $FE_ASG | $BE_ASG"
echo "ALB : $PUB_ALB | $INT_ALB"
echo "TG  : $FE_TG | $BE_TG"

aws cloudformation deploy --region "$REGION" \
  --stack-name "${PROJECT}-dashboard" \
  --template-file "$DIR/monitoring-dashboard.yaml" \
  --no-fail-on-empty-changeset \
  --tags "Project=$PROJECT" \
  --parameter-overrides \
    "ProjectName=$PROJECT" \
    "FrontendAsgName=$FE_ASG" "BackendAsgName=$BE_ASG" \
    "DbIdentifier=${PROJECT}-postgres" \
    "PublicAlbFullName=$PUB_ALB" "InternalAlbFullName=$INT_ALB" \
    "FrontendTgFullName=$FE_TG" "BackendTgFullName=$BE_TG"

echo
echo "OK. Ouvrez le dashboard :"
aws cloudformation describe-stacks --region "$REGION" --stack-name "${PROJECT}-dashboard" \
  --query "Stacks[0].Outputs[?OutputKey=='DashboardUrl'].OutputValue | [0]" --output text
