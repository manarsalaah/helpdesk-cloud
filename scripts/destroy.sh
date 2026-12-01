#!/usr/bin/env bash
# Destruction complete de l'infrastructure HelpDesk Cloud (ordre inverse du deploiement).
# A lancer OBLIGATOIREMENT en fin de chaque seance : NAT, ALB, endpoints et RDS continuent d'etre factures
# apres la fin de la session du Lab (environ 8 USD par jour pour l'architecture complete).
set -uo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"

# Ordre inverse des dependances. Ajouter ici les futures piles (cloudfront, alb, rds, monitoring...) AVANT 'compute'.
STACKS=(compute endpoints security nacl network)

for name in "${STACKS[@]}"; do
  stack="${PROJECT}-${name}"
  if aws cloudformation describe-stacks --region "$REGION" --stack-name "$stack" >/dev/null 2>&1; then
    echo ">>> Suppression de ${stack}"
    aws cloudformation delete-stack --region "$REGION" --stack-name "$stack"
    aws cloudformation wait stack-delete-complete --region "$REGION" --stack-name "$stack" \
      || { echo "ECHEC de suppression de ${stack} : voir la console CloudFormation (events)"; exit 1; }
  else
    echo "--- ${stack} : deja absente"
  fi
done

echo
echo "=== Verification : ressources facturees a l'heure encore actives (liste vide = tout est detruit) ==="
echo "-- Instances EC2 (tag Project=${PROJECT})"
aws ec2 describe-instances --region "$REGION" \
  --filters "Name=tag:Project,Values=${PROJECT}" "Name=instance-state-name,Values=pending,running,stopping,stopped" \
  --query "Reservations[].Instances[].InstanceId" --output text
echo "-- NAT Gateways (tag Project=${PROJECT})"
aws ec2 describe-nat-gateways --region "$REGION" \
  --filter "Name=tag:Project,Values=${PROJECT}" "Name=state,Values=pending,available,deleting" \
  --query "NatGateways[].[NatGatewayId,State]" --output text
echo "-- Endpoints VPC (tag Project=${PROJECT})"
aws ec2 describe-vpc-endpoints --region "$REGION" \
  --filters "Name=tag:Project,Values=${PROJECT}" \
  --query "VpcEndpoints[].[VpcEndpointId,State]" --output text
echo "-- Load balancers"
aws elbv2 describe-load-balancers --region "$REGION" \
  --query "LoadBalancers[].LoadBalancerName" --output text 2>/dev/null
echo "-- Instances RDS"
aws rds describe-db-instances --region "$REGION" \
  --query "DBInstances[].DBInstanceIdentifier" --output text 2>/dev/null
echo "-- Adresses IP elastiques non associees"
aws ec2 describe-addresses --region "$REGION" \
  --query "Addresses[?AssociationId==null].PublicIp" --output text
echo "(a noter dans docs/ : consommation restante dans AWS Academy)"
