# Démo alertes — runbook (CloudShell, Learner Lab)

Chaîne : **CloudWatch alarm / événements RDS & ASG → EventBridge → Lambda → SNS → e-mail**

## 0. Déploiement (à faire MAINTENANT, avant la démo)
```bash
cd helpdesk-cloud            # le repo, avec les 4 nouveaux fichiers copiés dedans
chmod +x scripts/*.sh
ALARM_EMAIL=ton.mail@exemple.com ./scripts/deploy-alerts.sh
```
1. Ouvrir le mail « AWS Notification - Subscription Confirmation » et **cliquer Confirm subscription**.
   (Si tu as déjà confirmé le topic `helpdesk-alarms`, lance sans `ALARM_EMAIL` : il est réutilisé.)
2. Test de la chaîne : lance la commande `aws lambda invoke ...` affichée à la fin du script → un mail « [ALERTE] TEST ALERTE » doit arriver.
3. Console CloudWatch > Alarms : les alarmes `helpdesk-alert-*` doivent être OK / Insufficient data (normal au début).

## Ce qu'on montre comme « configuré » (prefixe `helpdesk-alert-`)
| Alerte demandée | Ressource |
|---|---|
| Erreurs 5xx | `public-alb-5xx`, `internal-alb-5xx` (seuil 5 / min) |
| Erreurs 4xx | `public-alb-4xx` (seuil 10 / min) |
| CPU instances ≥ 80 | `frontend-cpu-80`, `backend-cpu-80` |
| CPU RDS ≥ 80 | `rds-cpu-80` |
| Instance unhealthy | `frontend-unhealthy`, `backend-unhealthy` |
| RDS failover / restart | règle EventBridge `helpdesk-alert-rds-events` |
| ASG crée / remplace une instance | règle `helpdesk-alert-asg-events` |

Déclencher 4xx en direct si le prof le demande : `for i in $(seq 25); do curl -s -o /dev/null http://<DNS_ALB>/inexistant-$i; done`

## Scénario 1 — RDS
```bash
CONFIRM_FAILURE=YES ./scripts/demo-rds-failure.sh
```
Force un failover Multi-AZ. Mails attendus : événement RDS (failover / restart) en quelques secondes, puis `backend-unhealthy` (le `/health` du backend teste la base) dans les 1–3 min.
Dire au prof : RDS n'a pas de métrique « unhealthy » : on utilise les événements RDS + l'état de santé du backend qui dépend de la base.
**Attention** : si le backend ne se reconnecte pas à la base après le failover, l'ASG backend remplacera ses instances (c'est aussi une preuve d'auto-réparation).

## Scénario 2 — Frontend + ASG
```bash
CONFIRM_FAILURE=YES ./scripts/demo-frontend-failure.sh
```
Arrête le service frontend sur toutes les instances. Ordre attendu des mails :
1. `[ALERTE CloudWatch] helpdesk-alert-frontend-unhealthy -> ALARM` (~1–3 min)
2. `[ASG] Instance i-... en cours de remplacement` (hook de terminaison : l'ASG attend 60 s **avant** de terminer / recréer)
3. `[ASG] Nouvelle instance creee i-...` (après le lancement)

Le script affiche en direct les instances de l'ASG et l'état du Target Group. Montrer aussi EC2 > Auto Scaling Groups > Activity.
Le site est indisponible tant que les nouvelles instances ne sont pas healthy (user data : `npm ci` + build, plusieurs minutes ; grace period 600 s). Prévenir le prof.

## Après la démo
Le site revient seul. Pour retirer les alertes : `aws cloudformation delete-stack --stack-name helpdesk-alerts`.
