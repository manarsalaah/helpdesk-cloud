#!/usr/bin/env bash
set -Eeuo pipefail

REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
command -v aws >/dev/null 2>&1 || { echo "ERREUR: AWS CLI introuvable." >&2; exit 1; }
aws sts get-caller-identity --region "$REGION" --output table

section() { printf '\n========== %s ==========\n' "$1"; }

section "Stacks CloudFormation du projet"
for name in network nacl security endpoints compute l5-data l4-application monitoring; do
  stack="${PROJECT}-${name}"
  status="$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$stack" \
    --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)"
  [[ -n "$status" && "$status" != "None" ]] && printf '%-34s %s\n' "$stack" "$status" || true
done

section "Instances EC2 portant le tag Project"
aws ec2 describe-instances --region "$REGION" \
  --filters "Name=tag:Project,Values=$PROJECT" "Name=instance-state-name,Values=pending,running,stopping,stopped" \
  --query 'Reservations[].Instances[].[InstanceId,InstanceType,State.Name,Placement.AvailabilityZone,PrivateIpAddress]' \
  --output table

section "NAT Gateways portant le tag Project"
aws ec2 describe-nat-gateways --region "$REGION" --filter "Name=tag:Project,Values=$PROJECT" \
  --query 'NatGateways[].[NatGatewayId,State,SubnetId]' --output table

section "Load Balancers (liste régionale; vérifier les tags pour isoler le projet)"
LB_ARNS="$(aws elbv2 describe-load-balancers --region "$REGION" --query 'LoadBalancers[].LoadBalancerArn' --output text)"
if [[ -n "$LB_ARNS" && "$LB_ARNS" != "None" ]]; then
  # La liste est volontairement explicitée: describe-load-balancers ne filtre pas directement par tag.
  for arn in $LB_ARNS; do
    tags="$(aws elbv2 describe-tags --region "$REGION" --resource-arns "$arn" \
      --query "TagDescriptions[0].Tags[?Key=='Project'].Value | [0]" --output text)"
    if [[ "$tags" == "$PROJECT" ]]; then
      aws elbv2 describe-load-balancers --region "$REGION" --load-balancer-arns "$arn" \
        --query 'LoadBalancers[].[LoadBalancerName,State.Code,Scheme,Type]' --output table
    fi
  done
else
  echo "Aucun Load Balancer dans la région."
fi

section "Instances RDS (vérifier les tags pour isoler le projet)"
aws rds describe-db-instances --region "$REGION" \
  --query 'DBInstances[].[DBInstanceIdentifier,DBInstanceStatus,DBInstanceClass,MultiAZ,PubliclyAccessible,AllocatedStorage]' \
  --output table

section "VPC Endpoints portant le tag Project"
aws ec2 describe-vpc-endpoints --region "$REGION" \
  --filters "Name=tag:Project,Values=$PROJECT" \
  --query 'VpcEndpoints[].[VpcEndpointId,ServiceName,VpcEndpointType,State]' --output table

section "Volumes EBS portant le tag Project"
aws ec2 describe-volumes --region "$REGION" --filters "Name=tag:Project,Values=$PROJECT" \
  --query 'Volumes[].[VolumeId,Size,State,AvailabilityZone]' --output table

cat <<EOF

IMPORTANT — ce rapport est un inventaire, PAS une facture ni une estimation fiable.
Les résultats RDS et Load Balancers peuvent inclure des ressources hors projet: vérifiez leurs tags.
Pour les coûts réels, utilisez AWS Billing / Cost Explorer dans le même compte et la même période.
Contrôlez aussi les snapshots, Elastic IP, trafic NAT, stockage S3, CloudWatch et endpoints.
EOF
