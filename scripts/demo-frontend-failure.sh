#!/usr/bin/env bash
# SCENARIO 2 : les instances frontend tombent -> alertes mail PUIS l'ASG recree des instances.
# On arrete le service Next.js sur toutes les instances frontend (via SSM) :
#  - Target Group : unhealthy -> alarme frontend-unhealthy (+ 5xx si trafic) -> Lambda -> mail
#  - l'ASG (health check ELB) termine les instances ; le hook de terminaison retient 60 s
#    et envoie un mail "instance en cours de remplacement" AVANT la creation des nouvelles
#  - mail "Nouvelle instance creee" quand l'ASG lance les remplacantes
set -Eeuo pipefail
REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
L4="${PROJECT}-l4-application"

[[ "${CONFIRM_FAILURE:-}" == "YES" ]] || { echo "Lancez avec CONFIRM_FAILURE=YES"; exit 1; }

ASG="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$L4" \
  --query "Stacks[0].Outputs[?OutputKey=='FrontendAsgName'].OutputValue | [0]" --output text)"
TG_ARN="$(aws cloudformation describe-stack-resource --region "$REGION" --stack-name "$L4" \
  --logical-resource-id FrontendTargetGroup --query StackResourceDetail.PhysicalResourceId --output text)"

IDS="$(aws autoscaling describe-auto-scaling-groups --region "$REGION" --auto-scaling-group-names "$ASG" \
  --query "AutoScalingGroups[0].Instances[?LifecycleState=='InService'].InstanceId" --output text)"
[[ -n "$IDS" ]] || { echo "Aucune instance InService dans $ASG"; exit 1; }
echo "ASG : $ASG"
echo "Instances ciblees : $IDS"
echo "AVANT :"; aws autoscaling describe-auto-scaling-groups --region "$REGION" --auto-scaling-group-names "$ASG" \
  --query 'AutoScalingGroups[0].Instances[].[InstanceId,AvailabilityZone,LifecycleState,HealthStatus]' --output table

echo ">>> $(date +%T) Arret du service frontend sur toutes les instances"
# shellcheck disable=SC2086
aws ssm send-command --region "$REGION" --document-name AWS-RunShellScript \
  --instance-ids $IDS --comment "demo: frontend down" \
  --parameters 'commands=["systemctl stop helpdesk-frontend"]' \
  --query 'Command.CommandId' --output text

echo ">>> Suivi toutes les 15 s (Ctrl+C pour quitter). Surveillez vos mails."
while true; do
  echo "----- $(date +%T)"
  aws autoscaling describe-auto-scaling-groups --region "$REGION" --auto-scaling-group-names "$ASG" \
    --query 'AutoScalingGroups[0].Instances[].[InstanceId,LifecycleState,HealthStatus]' --output text
  aws elbv2 describe-target-health --region "$REGION" --target-group-arn "$TG_ARN" \
    --query 'TargetHealthDescriptions[].[Target.Id,TargetHealth.State]' --output text
  sleep 15
done
