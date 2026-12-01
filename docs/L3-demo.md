# L3 — Réseau et socle de calcul : script de démonstration live

## Ce qui est déployé (IaC uniquement, piles CloudFormation)

| Pile | Fichier | Ressources |
| --- | --- | --- |
| helpdesk-network | `infra/network.yaml` | VPC, IGW, 10 sous-réseaux sur 2 AZ (public, frontend, LB interne, backend, données), 3 types de tables de routage, NAT Gateway régional, endpoint S3 |
| helpdesk-nacl | `infra/nacl.yaml` | 5 NACL (une par couche) |
| helpdesk-security | `infra/security.yaml` | SG ALB public, frontend, ALB interne, backend, RDS, endpoints |
| helpdesk-endpoints | `infra/endpoints.yaml` | Endpoints d'interface Systems Manager (ssm, ssmmessages, ec2messages) |
| helpdesk-compute | `infra/compute.yaml` | 1 instance backend t3.micro en sous-réseau privé (serveur Node.js minimal) |

Les coûts dépendent des ressources et de la durée ; voir `docs/L2-architecture-cout.md`. Stratégie d’état : `docs/etat-iac.md`.

## Avant la présentation (à faire AVANT la salle)

1. Recharger les identifiants AWS Academy, `aws sts get-caller-identity`.
2. Répétition complète : `CONFIRM_DEPLOY=YES ./scripts/deploy.sh` puis `CONFIRM_DESTROY=YES ./scripts/destroy.sh`.
3. **Premier déploiement : vérifier que le NAT régional est accepté par le Lab.** Si la pile `network` échoue sur la ressource `NatGateway`, relancer avec `NAT_MODE=zonal ./scripts/deploy.sh` (plan B, NAT classique dans le sous-réseau public A) et adapter la justification ci-dessous.
4. Tout relancer **10 minutes avant** de passer (User Data ≈ 2 min).

## Déroulé (≈ 5 min)

1. Montrer le dépôt : `infra/` (un module par pile), `scripts/`.
2. `./scripts/deploy.sh` (ou montrer le résultat si déjà lancé) : les piles dans l’ordre.
3. Console VPC : 10 sous-réseaux sur 2 AZ ; table publique (0.0.0.0/0 → IGW), tables privées (0.0.0.0/0 → NAT, route S3 → endpoint), table des données **sans route Internet**.
4. NACL : une par couche ; Security Groups : chaque couche n'accepte que la précédente, RDS uniquement le SG du backend.
5. Console EC2 : l'instance backend n'a **aucune IP publique**. Console Systems Manager > Session Manager : ouvrir une session, puis `curl localhost:3001/health` (`ok`) et `curl localhost:3001/egress` (renvoie l'IP publique du NAT : preuve de l'accès sortant).
6. Justifier l'accès sortant (§5.3) : voir ci-dessous.
7. `./scripts/destroy.sh` : destruction ordonnée et vérification finale (listes vides).

## Justification de l'accès sortant (§5.3)

Les couches frontend et backend, privées, doivent sortir vers Internet (installation de paquets au démarrage par le User Data, mises à jour, instances créées par l'Auto Scaling). Choix : **un NAT Gateway régional unique**, ressource du VPC cible de la route 0.0.0.0/0 des tables privées, qui s'étend automatiquement aux AZ utilisées. Alternatives écartées :

- IP publique sur les EC2 : expose les instances à Internet, contredit l'isolation en couches.
- Un NAT zonal par AZ : plus de ressources à gérer pour le même résultat (c'est le plan B).
- Aucun accès sortant : impossible avec un User Data qui installe des paquets.

Le trafic S3 ne passe pas par le NAT : il utilise l'endpoint de passerelle S3 (gratuit). L'administration passe par Session Manager (endpoints d'interface), sans SSH ni port ouvert.

## Questions probables

- Pourquoi un NAT, alors que le L2 initial n'en prévoyait pas ? → Remarque du prof après la présentation de l'architecture ; les couches privées en ont besoin ; coût suivi dans le budget (voir L2).
- Pourquoi des NACL en plus des Security Groups ? → Défense en profondeur au niveau du sous-réseau. Limite assumée : les NACL sont sans état, donc la règle de retour sur les ports éphémères (1024-65535) recouvre aussi les ports applicatifs (3000, 3001) ; l'isolation fine entre couches repose sur les Security Groups. Les NACL protègent surtout la couche des données (5432 depuis le backend uniquement, aucune sortie vers Internet).
- Pourquoi pas de SSH ? → Accès admin par Session Manager (`LabInstanceProfile`).
- Pourquoi CloudFormation ? → Service natif AWS, aucun fichier d'état à gérer, destruction propre pile par pile.
