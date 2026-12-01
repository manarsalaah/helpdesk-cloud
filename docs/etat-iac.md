# Stratégie d'état de l'infrastructure (IaC)

## Outil et principe

L'infrastructure est décrite en **CloudFormation**, une pile par module (`infra/*.yaml`). Il n'y a **aucun fichier d'état à stocker, verrouiller ou partager** : AWS conserve l'état de chaque pile (ressources créées, paramètres, sorties). C'est la différence avec Terraform, où il faudrait un backend distant (S3 + verrou).

## Modules et dépendances

| Ordre | Pile | Fichier | Contenu | Dépend de |
| --- | --- | --- | --- | --- |
| 1 | `helpdesk-network` | `network.yaml` | VPC, 10 sous-réseaux, IGW, NAT, tables de routage, endpoint S3 | — |
| 2 | `helpdesk-nacl` | `nacl.yaml` | 5 NACL (une par couche) et leurs règles | network |
| 3 | `helpdesk-security` | `security.yaml` | Security Groups par couche | network |
| 4 | `helpdesk-endpoints` | `endpoints.yaml` | Endpoints d'interface SSM (+ options) | network, security |
| 5 | `helpdesk-compute` | `compute.yaml` | Instance backend (L3) | network, security |

Les piles communiquent par **exports** (`Fn::ImportValue`). Une pile exportée ne peut pas être supprimée tant qu'une autre l'utilise : l'ordre de `scripts/destroy.sh` est donc l'inverse du déploiement. Les prochaines piles (ALB, Auto Scaling, RDS, CloudFront) s'ajouteront de la même façon.

## Cycle de vie

- **Déployer** : `./scripts/deploy.sh`. `aws cloudformation deploy` calcule un *change set* (aperçu des changements) puis l'applique ; relancer le script sans changement ne modifie rien (idempotent).
- **Modifier** : éditer le YAML, relancer `deploy.sh`. Les changements qui remplacent une ressource sont visibles dans le change set.
- **Détecter une dérive** (ressource modifiée à la main dans la console) : console CloudFormation > pile > *Detect drift*.
- **Détruire** : `./scripts/destroy.sh`, puis vérification des ressources facturées à l'heure (instances, NAT, endpoints, load balancers, RDS, adresses IP élastiques).
- **Reconstruire depuis zéro** (livrable L5) : `destroy.sh` puis `deploy.sh`, sans aucune étape manuelle.

## Règles du dépôt

- Aucun secret dans les templates ni dans Git (mots de passe et clés : Secrets Manager, L5).
- Tous les paramètres ont une valeur par défaut ; les variantes passent par des variables d'environnement de `deploy.sh` (`NAT_MODE`, `EXTRA_ENDPOINTS`).
- Contraintes du Learner Lab : pas de création de rôle IAM (le profil `LabInstanceProfile` existant est réutilisé), région `us-east-1`.
- Les identifiants AWS Academy expirent à chaque session mais les piles restent dans le compte : un `destroy.sh` reste possible après rechargement des identifiants.
