# Démonstration L6 — Sécurité et supervision

## Sécurité à démontrer
- ALB public : HTTP entrant uniquement sur le port 80 dans ce livrable (HTTPS/ACM reste à activer avant production).
- Frontend : trafic entrant uniquement depuis le SG de l'ALB public.
- ALB interne : trafic entrant uniquement depuis le SG frontend.
- Backend : trafic entrant uniquement depuis le SG de l'ALB interne.
- RDS : PostgreSQL 5432 uniquement depuis le SG backend ; base privée.
- Instances privées : administration via Systems Manager, sans SSH entrant ni IP publique.
- S3 : blocage de l'accès public, chiffrement SSE-S3 et refus du transport non TLS.

## Supervision
1. Déployer `infra/monitoring.yaml` avec `ALARM_EMAIL` défini.
2. Confirmer l'abonnement reçu par email (SNS exige une confirmation).
3. Ouvrir CloudWatch > Dashboards > `helpdesk-operations`.
4. Vérifier les alarmes CPU frontend, backend et RDS.
5. Lancer `scripts/cost-report.sh` et commenter les ressources facturables.

## Limite
Pour rester compatible avec les rôles restreints d'AWS Academy, les alarmes publient directement vers SNS. Aucune Lambda/EventBridge ni création de rôle IAM n'est requise dans cette version.
