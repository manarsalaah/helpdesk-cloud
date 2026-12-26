#!/usr/bin/env bash
# Deploiement complet : 6 stacks d'infra + alertes (si ALARM_EMAIL) + dashboard.
# Fonctionne dans AWS CloudShell (Linux) et Git Bash (Windows).
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
NAT_MODE="${NAT_MODE:-zonal}"
EXTRA_ENDPOINTS="${EXTRA_ENDPOINTS:-false}"
INSTANCE_PROFILE="${INSTANCE_PROFILE_NAME:-LabInstanceProfile}"
EMAIL="${ALARM_EMAIL:-}"
GITHUB_ZIP="${GITHUB_ZIP:-}"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="$(cd -- "$SCRIPT_DIR/../infra" && pwd)"
START_ALL=$SECONDS

die() { printf 'ERREUR: %s\n' "$*" >&2; exit 1; }
on_error() {
  local code=$?
  printf '\nÉCHEC (code %s, ligne %s). Les stacks déjà créées/modifiées ne sont pas annulées automatiquement.\n' \
    "$code" "${BASH_LINENO[0]:-inconnue}" >&2
  printf 'Contrôlez CloudFormation avant toute nouvelle tentative.\n' >&2
  exit "$code"
}
trap on_error ERR

# Chemin utilisable par l'AWS CLI (cygpath n'existe que sous Windows/Git Bash).
tpath() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
elapsed() { printf '%dm%02ds' $(( ($1) / 60 )) $(( ($1) % 60 )); }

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
for template in network.yaml nacl.yaml security.yaml endpoints.yaml l5-data.yaml l4-application.yaml monitoring-alerts.yaml monitoring-dashboard.yaml; do
  [[ -s "$INFRA_DIR/$template" ]] || die "Template absent ou vide: $INFRA_DIR/$template"
done

if [[ "${CONFIRM_DEPLOY:-}" != "YES" ]]; then
  cat <<MSG
AUCUNE RESSOURCE N'A ÉTÉ MODIFIÉE.
Déploiement prévu:
  Région: $REGION
  Projet: $PROJECT
  NAT: $NAT_MODE
  Endpoints supplémentaires: $EXTRA_ENDPOINTS
  Instance profile: $INSTANCE_PROFILE
  Code applicatif (GitHub): ${GITHUB_ZIP:-défaut du template}
  Alertes mail: $([[ -n "$EMAIL" ]] && echo "activées ($EMAIL)" || echo "désactivées (ALARM_EMAIL absent)")
  Dashboard CloudWatch: ${PROJECT}-operations
Le déploiement crée des ressources payantes (NAT, RDS Multi-AZ, ALB, endpoints...).
Après vérification, relancez avec CONFIRM_DEPLOY=YES.
MSG
  exit 2
fi

printf '\nVérification de l identité AWS...\n'
ACCOUNT_ID="$(aws sts get-caller-identity --region "$REGION" --query Account --output text)"
aws sts get-caller-identity --region "$REGION" --output table
if [[ "$ACCOUNT_ID" != "730335202145" ]]; then
  die "Mauvais compte AWS ! Déploiement annulé."
fi
printf 'Compte AWS autorisé.\n'

printf '\nValidation des templates CloudFormation...\n'
for template in network.yaml nacl.yaml security.yaml endpoints.yaml l5-data.yaml l4-application.yaml monitoring-alerts.yaml monitoring-dashboard.yaml; do
  aws cloudformation validate-template --region "$REGION" \
    --template-body "file://$(tpath "$INFRA_DIR/$template")" >/dev/null
  printf '  OK %s\n' "$template"
done

# Refuse de continuer si une stack existe dans un état transitoire ou en échec.
for name in network nacl security endpoints l5-data l4-application alerts dashboard; do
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
  local name="$1" template="$2" t0=$SECONDS
  shift 2
  printf '\n>>> %s  Déploiement de %s\n' "$(date +%T)" "${PROJECT}-${name}"
  aws cloudformation deploy \
    --region "$REGION" \
    --stack-name "${PROJECT}-${name}" \
    --template-file "$INFRA_DIR/$template" \
    --no-fail-on-empty-changeset \
    --tags "Project=$PROJECT" \
    --parameter-overrides "ProjectName=$PROJECT" "$@"
  printf '<<< %s  %s terminée en %s\n' "$(date +%T)" "${PROJECT}-${name}" "$(elapsed $((SECONDS - t0)))"
}

L4_EXTRA=("InstanceProfileName=$INSTANCE_PROFILE")
[[ -n "$GITHUB_ZIP" ]] && L4_EXTRA+=("GitHubRepoZip=$GITHUB_ZIP")

deploy_stack network network.yaml "NatMode=$NAT_MODE"
deploy_stack nacl nacl.yaml "NatMode=$NAT_MODE"
deploy_stack security security.yaml
deploy_stack endpoints endpoints.yaml "EnableExtraEndpoints=$EXTRA_ENDPOINTS"
deploy_stack l5-data l5-data.yaml
deploy_stack l4-application l4-application.yaml "${L4_EXTRA[@]}"

# Alertes (Lambda + SNS + EventBridge + alarmes) : le script lit lui-même les noms dans la stack l4.
if [[ -n "$EMAIL" ]]; then
  printf '\n>>> %s  Déploiement des alertes (%s-alerts)\n' "$(date +%T)" "$PROJECT"
  ALARM_EMAIL="$EMAIL" AWS_REGION="$REGION" PROJECT_NAME="$PROJECT" bash "$SCRIPT_DIR/deploy-alerts.sh"
else
  printf '\nALARM_EMAIL absent: stack alerts non déployée.\n'
fi

printf '\n>>> %s  Déploiement du dashboard (%s-dashboard)\n' "$(date +%T)" "$PROJECT"
AWS_REGION="$REGION" PROJECT_NAME="$PROJECT" bash "$SCRIPT_DIR/deploy-dashboard.sh"

ALB_DNS="$(aws elbv2 describe-load-balancers --region "$REGION" --names "${PROJECT}-public-alb" \
  --query 'LoadBalancers[0].DNSName' --output text 2>/dev/null || echo '?')"
cat <<MSG

==================== DÉPLOIEMENT TERMINÉ en $(elapsed $((SECONDS - START_ALL))) ====================
Application : http://$ALB_DNS
Les serveurs installent l'appli au démarrage : attendez 5 à 10 min que les Target Groups soient "healthy".
  aws elbv2 describe-target-health --region $REGION --target-group-arn \$(aws cloudformation describe-stack-resource --region $REGION --stack-name ${PROJECT}-l4-application --logical-resource-id FrontendTargetGroup --query StackResourceDetail.PhysicalResourceId --output text) --query 'TargetHealthDescriptions[].[Target.Id,TargetHealth.State]' --output text
Si ALARM_EMAIL a été fourni : CONFIRMEZ l'abonnement SNS dans le mail d'AWS Notifications.
Base neuve : seul le compte admin@helpdesk.local existe (recréez vos comptes de démo).
MSG
