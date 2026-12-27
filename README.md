# HelpDesk Cloud — AWS Academy (L1 à L5)

Projet académique d'une plateforme de gestion des demandes de support IT, déployée sur AWS avec CloudFormation.

## Architecture
Consulter [`docs/architecture-cible.md`](docs/architecture-cible.md) et les guides [`docs/L3-demo.md`](docs/L3-demo.md), [`docs/L4-demo.md`](docs/L4-demo.md), [`docs/L5-demo.md`](docs/L5-demo.md).

## Structure
- `app/backend` : API NestJS existante.
- `app/frontend` : portail Next.js minimal fonctionnel.
- `infra/network.yaml` : VPC, sous-réseaux, routage, NAT régional/zonal, S3 Gateway Endpoint.
- `infra/nacl.yaml`, `infra/security.yaml` : segmentation réseau.
- `infra/endpoints.yaml` : endpoints SSM et endpoints optionnels.
- `infra/compute.yaml` : instance de validation L3.
- `infra/l4-application.yaml` : CloudFront, ALB public/interne, ASG frontend/backend.
- `infra/l5-data.yaml` : RDS PostgreSQL privé Multi-AZ, Secrets Manager, S3 privé.
- `scripts/deploy.sh`, `scripts/destroy.sh` : orchestration CloudFormation.

## Prérequis
AWS CLI v2, Bash (Git Bash/WSL/Linux), session AWS Academy active, droits CloudFormation/EC2/ELB/CloudFront/RDS/S3/Secrets Manager et quotas suffisants. Région par défaut : `us-east-1`.

Le profil d'instance par défaut est `LabInstanceProfile` fourni par AWS Academy. Le compte doit autoriser son utilisation par EC2. Vérifier également que ce profil dispose des permissions S3 requises avant de prétendre que les pièces jointes sont stockées dans S3.

## Déploiement
**Attention : les ressources NAT, ALB, CloudFront, EC2, RDS et endpoints peuvent générer des coûts.** Ne lancer qu'après validation du budget et des quotas. Ce dépôt ne déclenche aucun déploiement automatiquement.

```bash
# Git Bash / WSL, après configuration de la session AWS Academy
export AWS_REGION=us-east-1
export PROJECT_NAME=helpdesk
export NAT_MODE=regional
export EXTRA_ENDPOINTS=false
bash scripts/deploy.sh
```

L'ordre de création est : réseau → NACL → SG → endpoints → instance L3 → données L5 → application L4. L'ordre L5 avant L4 permet de fournir les sorties RDS/bucket au lancement du backend.

## Destruction
```bash
bash scripts/destroy.sh
```
Le stack L5 possède une politique Snapshot sur RDS ; le snapshot conservé continue d'occuper du stockage et doit être supprimé séparément si l'enseignant l'autorise. Le script ne doit jamais cibler les stacks gérées par AWS Academy.


## Limites et validation
Les templates n'ont pas été déployés dans votre compte AWS depuis cet environnement. Le compte AWS Academy peut refuser certaines ressources ou tailles. Le backend source contient encore des points à finaliser pour une vraie production (permissions métier, migration TypeORM, intégration S3 complète, secrets récupérés via SDK, tests). Le template L4 télécharge le dépôt GitHub public au boot : remplacer par un artefact versionné/CI-CD pour un usage réel.
