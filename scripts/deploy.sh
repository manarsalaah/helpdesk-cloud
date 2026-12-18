#!/usr/bin/env bash
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
NAT_MODE="${NAT_MODE:-zonal}"
EXTRA_ENDPOINTS="${EXTRA_ENDPOINTS:-false}"
INSTANCE_PROFILE="${INSTANCE_PROFILE_NAME:-LabInstanceProfile}"
EMAIL="${ALARM_EMAIL:-}"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="$(cd -- "$SCRIPT_DIR/../infra" && pwd)"

die() { printf 'ERREUR: %s\n' "$*" >&2; exit 1; }
on_error() {
  local code=$?
  printf '\nÉCHEC (code %s, ligne %s). Les stacks déjà créées/modifiées ne sont pas annulées automatiquement.\n' \
    "$code" "${BASH_LINENO[0]:-inconnue}" >&2
  printf 'Contrôlez CloudFormation avant toute nouvelle tentative.\n' >&2
  exit "$code"
}
trap on_error ERR

[[ "$PROJECT" =~ ^[a-zA-Z][a-zA-Z0-9-]{1,40}$ ]] || die "PROJECT_NAME invalide."
[[ "$REGION" =~ ^[a-z]{2}(-gov)?-[a-z]+-[0-9]+$ ]] || die "AWS_REGION invalide."
[[ "$NAT_MODE" == "zonal" || "$NAT_MODE" == "regional" ]] || die "NAT_MODE doit être zonal ou regional."
[[ "$EXTRA_ENDPOINTS" == "true" || "$EXTRA_ENDPOINTS" == "false" ]] || die "EXTRA_ENDPOINTS doit être true ou false."
[[ -n "$INSTANCE_PROFILE" ]] || die "INSTANCE_PROFILE_NAME ne peut pas être vide."
if [[ -n "$EMAIL" && ! "$EMAIL" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
  die "ALARM_EMAIL n'a pas un format valide."
fi

command -v aws >/dev/null 2>&1 || die "AWS CLI introuvable."
[[ -d "$INFRA_DIR" ]] || die "Dossier infra introuvable: $INFRA_DIR"
for template in network.yaml nacl.yaml security.yaml endpoints.yaml l5-data.yaml l4-application.yaml monitoring.yaml; do
  [[ -s "$INFRA_DIR/$template" ]] || die "Template absent ou vide: $INFRA_DIR/$template"
done


if [[ "${CONFIRM_DEPLOY:-}" != "YES" ]]; then
  cat <<EOF
AUCUNE RESSOURCE N'A ÉTÉ MODIFIÉE.
Déploiement prévu:
  Région: $REGION
  Projet: $PROJECT
  NAT: $NAT_MODE
  Endpoints supplémentaires: $EXTRA_ENDPOINTS
  Instance profile: $INSTANCE_PROFILE
  Monitoring: $([[ -n "$EMAIL" ]] && echo activé || echo désactivé)
Le déploiement peut créer des ressources payantes.
Après vérification des quotas, permissions et coûts, relancez avec CONFIRM_DEPLOY=YES.
EOF
  exit 2
fi


printf '\nVérification de l identité AWS...\n'

ACCOUNT_ID="$(aws sts get-caller-identity \
  --region "$REGION" \
  --query Account \
  --output text)"

aws sts get-caller-identity --region "$REGION" --output table

if [[ "$ACCOUNT_ID" != "730335202145" ]]; then
  die "Mauvais compte AWS ! Déploiement annulé."
fi

printf "Compte AWS autorisé.\n"

printf '\nValidation des templates CloudFormation...\n'
for template in network.yaml nacl.yaml security.yaml endpoints.yaml l5-data.yaml l4-application.yaml; do
  TEMPLATE_PATH="$(cygpath -m "$INFRA_DIR/$template")"

  aws cloudformation validate-template \
    --region "$REGION" \
    --template-body "file://$TEMPLATE_PATH" >/dev/null
  printf '  OK %s\n' "$template"
done
if [[ -n "$EMAIL" ]]; then
  TEMPLATE_PATH="$(cygpath -m "$INFRA_DIR/monitoring.yaml")"

  aws cloudformation validate-template \
    --region "$REGION" \
    --template-body "file://$TEMPLATE_PATH" >/dev/null
  printf '  OK monitoring.yaml\n'
fi

# Refuse de continuer si une stack existe dans un état transitoire ou en échec.
for name in network nacl security endpoints l5-data l4-application monitoring; do
  stack="${PROJECT}-${name}"
  status="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$stack" \
    --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)"
  case "$status" in
    CREATE_IN_PROGRESS|UPDATE_IN_PROGRESS|UPDATE_COMPLETE_CLEANUP_IN_PROGRESS|\
    UPDATE_ROLLBACK_IN_PROGRESS|DELETE_IN_PROGRESS|REVIEW_IN_PROGRESS)
      die "La stack $stack est dans l'état $status. Attendez sa stabilisation."
      ;;
    *_FAILED|ROLLBACK_COMPLETE|UPDATE_ROLLBACK_COMPLETE)
      printf 'ATTENTION: %s est dans l’état %s; vérification manuelle requise.\n' "$stack" "$status" >&2
      [[ "${ALLOW_FAILED_STACKS:-}" == "YES" ]] || die "Définissez ALLOW_FAILED_STACKS=YES seulement après analyse de la stack."
      ;;
  esac
done

deploy_stack() {
  local name="$1" template="$2"
  shift 2
  printf '\n>>> Déploiement de %s\n' "${PROJECT}-${name}"
  aws cloudformation deploy \
    --region "$REGION" \
    --stack-name "${PROJECT}-${name}" \
    --template-file "$INFRA_DIR/$template" \
    --no-fail-on-empty-changeset \
    --tags "Project=$PROJECT" \
    --parameter-overrides "ProjectName=$PROJECT" "$@"
}

deploy_stack network network.yaml "NatMode=$NAT_MODE"
deploy_stack nacl nacl.yaml "NatMode=$NAT_MODE"
deploy_stack security security.yaml
deploy_stack endpoints endpoints.yaml "EnableExtraEndpoints=$EXTRA_ENDPOINTS"
deploy_stack l5-data l5-data.yaml
deploy_stack l4-application l4-application.yaml "InstanceProfileName=$INSTANCE_PROFILE"




if [[ -n "$EMAIL" ]]; then
  FE_ASG="$(aws cloudformation describe-stacks \
    --region "$REGION" \
    --stack-name "${PROJECT}-l4-application" \
    --query "Stacks[0].Outputs[?OutputKey=='FrontendAsgName'].OutputValue | [0]" \
    --output text)"

  BE_ASG="$(aws cloudformation describe-stacks \
    --region "$REGION" \
    --stack-name "${PROJECT}-l4-application" \
    --query "Stacks[0].Outputs[?OutputKey=='BackendAsgName'].OutputValue | [0]" \
    --output text)"

  [[ -n "$FE_ASG" && "$FE_ASG" != "None" ]] || die "Output FrontendAsgName absent."
  [[ -n "$BE_ASG" && "$BE_ASG" != "None" ]] || die "Output BackendAsgName absent."

  deploy_stack monitoring monitoring.yaml \
    "AlarmEmail=$EMAIL" \
    "FrontendAsgName=$FE_ASG" \
    "BackendAsgName=$BE_ASG" \
    "DbIdentifier=${PROJECT}-postgres"
else
  printf '\nALARM_EMAIL absent: stack monitoring non déployée.\n'
fi



printf '\nDéploiement terminé. Vérifiez chaque stack, les sorties CloudFormation et les Target Groups.\n'
printf 'Ce script ne vérifie pas à lui seul les permissions IAM effectives du LabInstanceProfile ni la santé applicative.\n'
