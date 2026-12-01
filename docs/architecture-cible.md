# Architecture cible L1–L5

```mermaid
flowchart TB
  U[Utilisateur] --> CF[CloudFront HTTPS]
  CF --> ALBP[ALB public - 2 AZ]
  ALBP --> FE[ASG Frontend Next.js - subnets privés]
  FE --> ALBI[ALB interne - 2 AZ]
  ALBI --> BE[ASG Backend NestJS - subnets privés]
  BE --> RDS[(RDS PostgreSQL Multi-AZ - subnets Data)]
  BE --> S3[(Bucket S3 privé - pièces jointes)]
  FE --> NAT[NAT Gateway régional - sorties nécessaires]
  BE --> NAT
  S3 -. Gateway Endpoint .- BE
```

## Segmentation réseau
- Public : ALB public et NAT/Internet Gateway.
- Frontend : instances Next.js sans IP publique.
- Load balancer interne : ALB privé.
- Backend : instances NestJS sans IP publique.
- Data : RDS privé sans route par défaut Internet.
- Les SG sont stateful ; les NACL sont stateless et doivent prévoir les ports éphémères de retour.

## Étendue réellement livrée dans le dépôt
L1–L3 : VPC, sous-réseaux multi-AZ, routage, NAT, S3 Gateway Endpoint, NACL, SG, endpoints SSM et instance de démonstration.
L4 : ALB public/interne, CloudFront, ASG frontend/backend multi-AZ.
L5 : RDS PostgreSQL Multi-AZ privé, secret généré et bucket S3 privé.

Les templates sont un socle de projet pédagogique. La validation finale nécessite un déploiement dans le compte AWS Academy, des tests de santé/accès, la vérification des quotas et l'intégration IAM/S3 de l'application.
