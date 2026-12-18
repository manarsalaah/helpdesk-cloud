#!/usr/bin/env bash
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
INSTANCE_ID="${INSTANCE_ID:-}"
die() { printf 'ERREUR: %s\n' "$*" >&2; exit 1; }

command -v aws >/dev/null 2>&1 || die "AWS CLI introuvable."
[[ "${CONFIRM_FAILURE:-}" == "YES" ]] || die "Définissez CONFIRM_FAILURE=YES pour autoriser le test."
[[ "$INSTANCE_ID" =~ ^i-[a-fA-F0-9]+$ ]] || die "Définissez INSTANCE_ID avec un identifiant EC2 valide."

aws sts get-caller-identity --region "$REGION" --output table
INSTANCE_STATE="$(aws ec2 describe-instances --region "$REGION" --instance-ids "$INSTANCE_ID" \
  --query 'Reservations[0].Instances[0].State.Name' --output text)"
[[ "$INSTANCE_STATE" == "running" ]] || die "L'instance doit être running (état actuel: $INSTANCE_STATE)."

ASG_NAME="$(aws autoscaling describe-auto-scaling-instances --region "$REGION" \
  --instance-ids "$INSTANCE_ID" --query 'AutoScalingInstances[0].AutoScalingGroupName' --output text)"
[[ -n "$ASG_NAME" && "$ASG_NAME" != "None" ]] || die "Cette instance n'appartient à aucun Auto Scaling Group."

# Exige une appartenance clairement identifiable au projet.
ASG_PROJECT="$(aws autoscaling describe-auto-scaling-groups --region "$REGION" \
  --auto-scaling-group-names "$ASG_NAME" \
  --query "AutoScalingGroups[0].Tags[?Key=='Project'].Value | [0]" --output text)"
if [[ "$ASG_PROJECT" != "$PROJECT" ]]; then
  die "Le tag Project de l'ASG n'est pas '$PROJECT' (valeur: ${ASG_PROJECT:-absente}). Aucun arrêt effectué."
fi

read -r DESIRED MIN HEALTHY <<<"$(aws autoscaling describe-auto-scaling-groups --region "$REGION" \
  --auto-scaling-group-names "$ASG_NAME" \
  --query 'AutoScalingGroups[0].[DesiredCapacity,MinSize,length(Instances[?LifecycleState==`InService` && HealthStatus==`Healthy`])]' \
  --output text)"
[[ "$HEALTHY" =~ ^[0-9]+$ ]] || die "Impossible de déterminer le nombre d'instances saines."
(( HEALTHY >= 2 )) || die "Au moins deux instances InService/Healthy sont exigées avant le test."
(( DESIRED > MIN )) || die "DesiredCapacity doit être supérieure à MinSize pour permettre le remplacement."

printf '\nInstance ciblée: %s\nASG: %s\nInstances saines avant test: %s\n' "$INSTANCE_ID" "$ASG_NAME" "$HEALTHY"
echo "L'instance sera terminée par Auto Scaling sans diminuer la capacité souhaitée."
read -r -p "Tapez exactement TERMINATE-$INSTANCE_ID pour confirmer: " answer
[[ "$answer" == "TERMINATE-$INSTANCE_ID" ]] || { echo "Test annulé."; exit 0; }

aws autoscaling terminate-instance-in-auto-scaling-group --region "$REGION" \
  --instance-id "$INSTANCE_ID" --no-should-decrement-desired-capacity
echo "Demande envoyée. Surveillez l'ASG et le Target Group jusqu'au retour à l'état healthy."
