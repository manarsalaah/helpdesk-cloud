#!/usr/bin/env bash
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
TARGET_GROUP_ARN="${TARGET_GROUP_ARN:-}"
MIN_HEALTHY="${MIN_HEALTHY_TARGETS:-1}"
die() { printf 'ERREUR: %s\n' "$*" >&2; exit 1; }

command -v aws >/dev/null 2>&1 || die "AWS CLI introuvable."
[[ -n "$TARGET_GROUP_ARN" ]] || die "Définissez TARGET_GROUP_ARN."
[[ "$MIN_HEALTHY" =~ ^[0-9]+$ ]] || die "MIN_HEALTHY_TARGETS doit être un entier positif ou nul."

aws elbv2 describe-target-health --region "$REGION" --target-group-arn "$TARGET_GROUP_ARN" \
  --query 'TargetHealthDescriptions[].[Target.Id,TargetHealth.State,TargetHealth.Reason,TargetHealth.Description]' \
  --output table

COUNTS="$(aws elbv2 describe-target-health --region "$REGION" --target-group-arn "$TARGET_GROUP_ARN" \
  --query 'length(TargetHealthDescriptions[?TargetHealth.State==`healthy`])' --output text)"
TOTAL="$(aws elbv2 describe-target-health --region "$REGION" --target-group-arn "$TARGET_GROUP_ARN" \
  --query 'length(TargetHealthDescriptions[])' --output text)"
[[ "$COUNTS" =~ ^[0-9]+$ && "$TOTAL" =~ ^[0-9]+$ ]] || die "Impossible de lire les états des cibles."

printf '\nCibles healthy: %s / %s | Minimum attendu: %s\n' "$COUNTS" "$TOTAL" "$MIN_HEALTHY"
if (( COUNTS < MIN_HEALTHY )); then
  echo "ÉCHEC: le nombre de cibles saines est inférieur au minimum attendu." >&2
  exit 1
fi
echo "OK: le minimum de cibles saines est atteint."
