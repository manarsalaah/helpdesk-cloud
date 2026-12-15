#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"

if [[ "${CONFIRM_DESTROY:-}" != "YES" ]]; then
  echo "Suppression des stacks ${PROJECT}-* uniquement. RDS conserve un snapshot et les buckets S3 sont conserves (DeletionPolicy: Retain)."
  echo "Après vérification, relancez avec CONFIRM_DESTROY=YES."
  exit 2
fi

for name in l4-application l5-data compute endpoints security nacl network; do
  stack="${PROJECT}-${name}"
  status="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$stack" --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)"
  if [[ -n "$status" && "$status" != "None" ]]; then
    echo ">>> Suppression $stack ($status)"
    aws cloudformation delete-stack --region "$REGION" --stack-name "$stack"
    aws cloudformation wait stack-delete-complete --region "$REGION" --stack-name "$stack"
  fi
done

echo "Stacks HelpDesk supprimés. Vérifier séparément les snapshots RDS et buckets S3 conservés."
