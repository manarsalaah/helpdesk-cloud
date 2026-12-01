# L2 — Architecture AWS et estimation des coûts

## Choix techniques
- VPC `10.0.0.0/16`, deux AZ, sous-réseaux séparés public/frontend/internal-ALB/backend/data.
- CloudFront + ALB public pour l'entrée HTTPS ; ALB interne pour isoler l'API.
- ASG frontend et backend sur deux AZ pour le remplacement automatique des instances.
- RDS PostgreSQL Multi-AZ en sous-réseaux Data sans exposition publique.
- S3 privé pour les pièces jointes et Gateway Endpoint pour le trafic S3 privé.
- NAT Gateway régional pour les téléchargements/flux sortants nécessaires depuis les couches privées.
- Session Manager pour l'administration, sans SSH entrant.

## Coûts
Le coût dépend de la région, du trafic, du stockage, du nombre d'AZ actives et des heures de fonctionnement. Les éléments les plus sensibles sont : NAT Gateway (heure + données traitées), ALB (heure + LCU), CloudFront (requêtes + transfert), EC2/ASG, RDS Multi-AZ, EBS, Secrets Manager et endpoints d'interface. Le Gateway Endpoint S3 n'a pas de tarif horaire, mais les requêtes et le stockage S3 restent facturés.

Aucun montant global fixe n'est garanti dans ce document : renseigner le calculateur AWS avec les paramètres réellement retenus et les tarifs `us-east-1` au moment de la soutenance. AWS Academy peut imposer des quotas ou interdire certaines ressources. Ne pas lancer le déploiement sans vérifier le budget et l'autorisation de l'encadrant.

## Réduction des coûts en séance
- Déployer uniquement pendant la séance ; détruire les ressources non persistantes ensuite.
- Conserver le snapshot RDS uniquement si demandé pour la démonstration ; il reste facturé.
- Désactiver les endpoints d'interface optionnels.
- Utiliser le minimum d'instances et surveiller NAT/ALB/RDS, qui représentent les postes majeurs.
