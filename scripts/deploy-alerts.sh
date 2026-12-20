#!/usr/bin/env bash
# Deploie la stack d'alertes (CloudShell / Learner Lab).
# Usage : ALARM_EMAIL=toi@mail.com ./scripts/deploy-alerts.sh
#   ou    EXISTING_TOPIC_ARN=arn:aws:sns:... ./scripts/deploy-alerts.sh   (topic deja confirme)
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
EMAIL="${ALARM_EMAIL:-}"
TOPIC="${EXISTING_TOPIC_ARN:-}"
L4="${PROJECT}-l4-application"
DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../infra" && pwd)"

die() { echo "ERREUR: $*" >&2; exit 1; }
res() { aws cloudformation describe-stack-resource --region "$REGION" --stack-name "$L4" \
          --logical-resource-id "$1" --query StackResourceDetail.PhysicalResourceId --output text; }
out() { aws cloudformation describe-stacks --region "$REGION" --stack-name "$L4" \
          --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue | [0]" --output text; }

# Si aucun email/topic fourni : reutilise le topic de la stack monitoring existante
if [[ -z "$EMAIL" && -z "$TOPIC" ]]; then
  TOPIC="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "${PROJECT}-monitoring" \
    --query "Stacks[0].Outputs[?OutputKey=='AlarmTopicArn'].OutputValue | [0]" --output text 2>/dev/null || true)"
  [[ -n "$TOPIC" && "$TOPIC" != "None" ]] || die "Definissez ALARM_EMAIL=... (ou EXISTING_TOPIC_ARN=...)."
  echo "Topic existant reutilise : $TOPIC"
fi

FE_ASG="$(out FrontendAsgName)"; BE_ASG="$(out BackendAsgName)"
PUB_ALB="$(res PublicAlb)";      INT_ALB="$(res InternalAlb)"
FE_TG="$(res FrontendTargetGroup)"; BE_TG="$(res BackendTargetGroup)"
# ARN -> noms courts attendus par les dimensions CloudWatch
PUB_ALB="${PUB_ALB#*:loadbalancer/}"; INT_ALB="${INT_ALB#*:loadbalancer/}"
FE_TG="${FE_TG##*:}"; BE_TG="${BE_TG##*:}"

echo "Frontend ASG : $FE_ASG | Backend ASG : $BE_ASG"
echo "ALB public   : $PUB_ALB | ALB interne : $INT_ALB"
echo "TG frontend  : $FE_TG   | TG backend   : $BE_TG"

aws cloudformation deploy --region "$REGION" \
  --stack-name "${PROJECT}-alerts" \
  --template-file "$DIR/monitoring-alerts.yaml" \
  --no-fail-on-empty-changeset \
  --tags "Project=$PROJECT" \
  --parameter-overrides \
    "ProjectName=$PROJECT" "AlarmEmail=$EMAIL" "ExistingTopicArn=$TOPIC" \
    "FrontendAsgName=$FE_ASG" "BackendAsgName=$BE_ASG" \
    "DbIdentifier=${PROJECT}-postgres" \
    "PublicAlbFullName=$PUB_ALB" "InternalAlbFullName=$INT_ALB" \
    "FrontendTgFullName=$FE_TG" "BackendTgFullName=$BE_TG"

echo
echo "OK. Si un nouveau topic a ete cree : CONFIRMEZ l'abonnement dans l'email recu de AWS Notifications."
echo "Test rapide de la chaine Lambda -> SNS -> mail :"
echo "  aws lambda invoke --region $REGION --function-name ${PROJECT}-alert-formatter --cli-binary-format raw-in-base64-out \\"
echo "    --payload '{\"source\":\"test\",\"detail-type\":\"TEST ALERTE\",\"detail\":{}}' /tmp/out.json && cat /tmp/out.json"
