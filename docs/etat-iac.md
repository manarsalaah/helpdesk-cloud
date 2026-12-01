# Stratégie d’état de l’infrastructure (IaC)

L’infrastructure est décrite avec CloudFormation : AWS conserve l’état de chaque pile (aucun fichier Terraform state à stocker). Les piles communiquent par exports/imports `Fn::ImportValue`.

| Ordre | Pile | Fichier | Contenu |
|---:|---|---|---|
| 1 | `helpdesk-network` | `network.yaml` | VPC, 10 sous-réseaux, IGW, NAT, routes, S3 Gateway Endpoint |
| 2 | `helpdesk-nacl` | `nacl.yaml` | NACL par couche |
| 3 | `helpdesk-security` | `security.yaml` | SG par couche |
| 4 | `helpdesk-endpoints` | `endpoints.yaml` | Endpoints SSM et options |
| 5 | `helpdesk-compute` | `compute.yaml` | Instance de validation L3 |
| 6 | `helpdesk-l5-data` | `l5-data.yaml` | RDS privé Multi-AZ, secret DB, bucket S3 |
| 7 | `helpdesk-l4-application` | `l4-application.yaml` | CloudFront, ALB public/interne, ASG multi-AZ |

L5 est créé avant L4 dans le script pour préparer les ressources de données avant les instances applicatives. La présentation pédagogique reste L3 puis L4 puis L5.

## Cycle de vie
- Déployer : `CONFIRM_DEPLOY=YES bash scripts/deploy.sh` après validation des coûts et quotas.
- Détecter une dérive : console CloudFormation > pile > Detect drift.
- Détruire : `CONFIRM_DESTROY=YES bash scripts/destroy.sh`. L’ordre est inverse des dépendances.
- RDS utilise `DeletionPolicy: Snapshot` : le snapshot est conservé et peut continuer à générer des frais.

## Contraintes
Le profil `LabInstanceProfile` est fourni par AWS Academy. Le dépôt ne modifie pas le rôle IAM Academy. Vérifier les permissions réellement attachées au profil avant d'utiliser S3 ou Secrets Manager depuis EC2. Les templates doivent être validés par `cfn-lint` puis par un déploiement réel ; les quotas Academy peuvent bloquer NAT régional, CloudFront, ALB ou RDS Multi-AZ.
