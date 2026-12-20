#!/usr/bin/env bash
# Met a jour UNIQUEMENT la stack helpdesk-l4-application pour activer les mails SES,
# puis remplace les instances backend (elles retelechargent le code depuis GitHub).
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
STACK="${PROJECT}-l4-application"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE="$SCRIPT_DIR/../infra/l4-application.yaml"

die() { printf 'ERREUR: %s\n' "$*" >&2; exit 1; }
command -v aws >/dev/null 2>&1 || die "AWS CLI introuvable."
[[ -s "$TEMPLATE" ]] || die "Template introuvable: $TEMPLATE"
[[ -n "${MAIL_FROM:-}" ]] || die "Definissez MAIL_FROM=adresse-verifiee-dans-SES (ex: MAIL_FROM=moi@gmail.com)."

printf 'Compte: %s | Region: %s | Stack: %s\n' \
  "$(aws sts get-caller-identity --query Account --output text)" "$REGION" "$STACK"

STATUS="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" \
  --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)"
case "$STATUS" in
  CREATE_COMPLETE|UPDATE_COMPLETE) ;;
  *) die "Stack $STACK introuvable ou dans l'etat '$STATUS'." ;;
esac

VERIF="$(aws ses get-identity-verification-attributes --region "$REGION" --identities "$MAIL_FROM" \
  --query "VerificationAttributes.\"$MAIL_FROM\".VerificationStatus" --output text 2>/dev/null || echo "Erreur")"
printf 'Statut SES de %s : %s\n' "$MAIL_FROM" "$VERIF"
[[ "$VERIF" == "Success" ]] || die "Adresse non verifiee dans SES (ou SES inaccessible). Lancez: aws ses verify-email-identity --region $REGION --email-address $MAIL_FROM puis cliquez sur le lien recu."

if [[ "${CONFIRM_UPDATE:-}" != "YES" ]]; then
  cat <<MSG
AUCUNE MODIFICATION EFFECTUEE.
Va mettre a jour $STACK (MailFrom=$MAIL_FROM)${GITHUB_ZIP:+ et GitHubRepoZip=$GITHUB_ZIP}, puis remplacer les instances backend.
Les autres stacks ne sont pas touchees. Pour confirmer: CONFIRM_UPDATE=YES
MSG
  exit 2
fi

# Conserve les valeurs actuelles de tous les parametres existants.
PARAMS=()
for key in $(aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" \
    --query 'Stacks[0].Parameters[].ParameterKey' --output text); do
  [[ "$key" == "MailFrom" ]] && continue
  if [[ "$key" == "GitHubRepoZip" && -n "${GITHUB_ZIP:-}" ]]; then
    PARAMS+=("ParameterKey=$key,ParameterValue=$GITHUB_ZIP")
  else
    PARAMS+=("ParameterKey=$key,UsePreviousValue=true")
  fi
done
PARAMS+=("ParameterKey=MailFrom,ParameterValue=$MAIL_FROM")

echo "Mise a jour de la stack..."
if ! OUT="$(aws cloudformation update-stack --region "$REGION" --stack-name "$STACK" \
    --template-body "file://$TEMPLATE" --parameters "${PARAMS[@]}" 2>&1)"; then
  if grep -q "No updates are to be performed" <<<"$OUT"; then
    echo "Stack deja a jour (MailFrom identique)."
  else
    die "$OUT"
  fi
else
  aws cloudformation wait stack-update-complete --region "$REGION" --stack-name "$STACK"
  echo "Stack mise a jour."
fi

BE_ASG="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" \
  --query "Stacks[0].Outputs[?OutputKey=='BackendAsgName'].OutputValue | [0]" --output text)"
echo "Remplacement des instances backend ($BE_ASG)..."
aws autoscaling start-instance-refresh --region "$REGION" --auto-scaling-group-name "$BE_ASG" \
  --preferences '{"MinHealthyPercentage":50,"InstanceWarmup":300}' >/dev/null

cat <<MSG

Instance refresh lance (5 a 15 minutes). Suivi:
  aws autoscaling describe-instance-refreshes --region $REGION --auto-scaling-group-name $BE_ASG \\
    --query 'InstanceRefreshes[0].[Status,PercentageComplete]' --output text
Quand Status = Successful, testez l'application.
MSG
