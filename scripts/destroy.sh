#!/usr/bin/env bash
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
# Ordre de suppression : dashboard et alertes d'abord (le hook d'alerte est attache aux ASG de l4).
STACKS=(dashboard alerts monitoring l4-application l5-data compute endpoints security nacl network)
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
START_ALL=$SECONDS
elapsed() { printf '%dm%02ds' $(( ($1) / 60 )) $(( ($1) % 60 )); }

die() { printf 'ERREUR: %s\n' "$*" >&2; exit 1; }
command -v aws >/dev/null 2>&1 || die "AWS CLI introuvable."
[[ "$PROJECT" =~ ^[a-zA-Z][a-zA-Z0-9-]{1,40}$ ]] || die "PROJECT_NAME invalide."

IDENTITY="$(aws sts get-caller-identity --region "$REGION" --query '[Account,Arn]' --output text)"
printf 'Compte / identité AWS: %s\n' "$IDENTITY"
printf 'Projet ciblé: %s | Région: %s\n' "$PROJECT" "$REGION"

[[ "${CONFIRM_DESTROY:-}" == "YES" ]] || {
  cat <<EOF
AUCUNE RESSOURCE N'A ÉTÉ SUPPRIMÉE.
Cette opération supprimera les stacks: ${PROJECT}-{${STACKS[*]}}.
Le bucket S3 des pièces jointes est vidé automatiquement (objets et versions) avant la suppression de l5-data.
La base RDS est configurée pour conserver un snapshot final; ce snapshot peut rester facturé.
Pour confirmer, définissez CONFIRM_DESTROY=YES.
EOF
  exit 2
}
[[ "${CONFIRM_PROJECT_NAME:-}" == "$PROJECT" ]] ||
  die "Pour confirmer le bon projet, définissez aussi CONFIRM_PROJECT_NAME=$PROJECT."

printf '\nStacks qui seront traitées:\n'
found=0
for name in "${STACKS[@]}"; do
  stack="${PROJECT}-${name}"
  status="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$stack" \
    --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)"
  if [[ -n "$status" && "$status" != "None" ]]; then
    printf '  %-32s %s\n' "$stack" "$status"
    found=1
  fi
done
[[ "$found" -eq 1 ]] || { echo "Aucune stack du projet trouvée."; exit 0; }

read -r -p "Tapez exactement '${PROJECT}' pour lancer la suppression: " answer
[[ "$answer" == "$PROJECT" ]] || { echo "Suppression annulée."; exit 0; }

for name in "${STACKS[@]}"; do
  stack="${PROJECT}-${name}"
  status="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$stack" \
    --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)"
  if [[ -z "$status" || "$status" == "None" ]]; then
    continue
  fi
  case "$status" in
    DELETE_IN_PROGRESS) echo "$stack est déjà en cours de suppression." ;;
    CREATE_IN_PROGRESS|UPDATE_IN_PROGRESS|UPDATE_ROLLBACK_IN_PROGRESS|\
    UPDATE_COMPLETE_CLEANUP_IN_PROGRESS|REVIEW_IN_PROGRESS)
      die "$stack est dans l'état $status; arrêt pour éviter une suppression concurrente."
      ;;
  esac
  printf '\n>>> %s  Suppression de %s (%s)\n' "$(date +%T)" "$stack" "$status"
  t0=$SECONDS
  if [[ "$name" == "l5-data" ]]; then
    echo "Vidage du bucket S3 (versioning activé)..."
    bash "$SCRIPT_DIR/empty-bucket.sh"
  fi
  aws cloudformation delete-stack --region "$REGION" --stack-name "$stack"
  if ! aws cloudformation wait stack-delete-complete --region "$REGION" --stack-name "$stack"; then
    echo "Échec de suppression de $stack. Les stacks suivantes ne seront pas supprimées." >&2
    echo "Inspectez les événements CloudFormation et les ressources qui empêchent la suppression." >&2
    exit 1
  fi
  printf '<<< %s  %s supprimée en %s\n' "$(date +%T)" "$stack" "$(elapsed $((SECONDS - t0)))"
done

cat <<EOF

Suppression des stacks terminée en $(elapsed $((SECONDS - START_ALL))).
Contrôles manuels indispensables:
  - snapshots RDS conservés;
  - bucket S3 et éventuels objets/versioning;
  - Elastic IP / NAT Gateway / VPC endpoints restants;
  - volumes EBS et autres ressources détachées;
  - coûts encore visibles dans Billing / Cost Explorer.
Snapshots RDS laissés par la suppression (à supprimer si inutiles, ils sont facturés):
  aws rds describe-db-snapshots --region $REGION --query "DBSnapshots[?contains(DBSnapshotIdentifier,'${PROJECT}')].[DBSnapshotIdentifier,Status]" --output text
  aws rds delete-db-snapshot --region $REGION --db-snapshot-identifier <identifiant>
EOF
