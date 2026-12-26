#!/usr/bin/env bash
# Vide le bucket S3 des pieces jointes (necessaire avant de supprimer la stack l5-data).
# Usage: ./scripts/empty-bucket.sh [nom-du-bucket]   (par defaut : lu dans la stack l5-data)
set -Eeuo pipefail
REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BUCKET="${1:-}"
if [[ -z "$BUCKET" ]]; then
  BUCKET="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "${PROJECT}-l5-data" \
    --query "Stacks[0].Outputs[?OutputKey=='AttachmentsBucketName'].OutputValue | [0]" --output text 2>/dev/null || true)"
fi
if [[ -z "$BUCKET" || "$BUCKET" == "None" ]]; then echo "Aucun bucket a vider."; exit 0; fi
python3 -c "import boto3" 2>/dev/null || pip3 install --user -q boto3
python3 "$DIR/empty_bucket.py" "$BUCKET" "$REGION"
