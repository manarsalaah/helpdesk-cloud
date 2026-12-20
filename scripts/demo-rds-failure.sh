#!/usr/bin/env bash
# SCENARIO 1 : RDS en difficulte -> alertes mail.
# Force un failover Multi-AZ (reboot avec bascule). La base devient indisponible ~1-2 min :
#  - evenements RDS (failover / restart)  -> EventBridge -> Lambda -> SNS -> mail
#  - /health du backend renvoie 503 (il teste la base) -> backend unhealthy -> alarme -> mail
set -Eeuo pipefail
REGION="${AWS_REGION:-us-east-1}"
DB="${DB_IDENTIFIER:-helpdesk-postgres}"

[[ "${CONFIRM_FAILURE:-}" == "YES" ]] || { echo "Lancez avec CONFIRM_FAILURE=YES"; exit 1; }

aws rds describe-db-instances --region "$REGION" --db-instance-identifier "$DB" \
  --query 'DBInstances[0].[DBInstanceStatus,MultiAZ,AvailabilityZone,SecondaryAvailabilityZone]' --output table

echo ">>> $(date +%T) Failover force de $DB"
aws rds reboot-db-instance --region "$REGION" --db-instance-identifier "$DB" --force-failover \
  --query 'DBInstance.DBInstanceStatus' --output text

echo ">>> Suivi du statut (Ctrl+C pour quitter). Surveillez vos mails."
while true; do
  S="$(aws rds describe-db-instances --region "$REGION" --db-instance-identifier "$DB" \
      --query 'DBInstances[0].[DBInstanceStatus,AvailabilityZone]' --output text)"
  echo "$(date +%T)  $S"
  sleep 10
done
