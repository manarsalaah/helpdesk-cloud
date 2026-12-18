# Démonstration L7 — Tests et exploitation

1. Vérifier `/health` sur le DNS de l'ALB public.
2. Lancer un test modéré : `BASE_URL=http://<DNS-ALB> REQUEST_COUNT=100 CONCURRENCY=5 ./scripts/load-test.sh`.
3. Vérifier les cibles ALB avec `./scripts/recovery-test.sh` et `TARGET_GROUP_ARN`.
4. Sur une instance de test seulement, lancer `CONFIRM_FAILURE=YES INSTANCE_ID=i-... ./scripts/inject-failure.sh`.
5. Vérifier que l'ASG recrée une instance et que la cible revient à `healthy`.
6. Capturer les métriques CloudWatch et noter les temps de rétablissement.

Ne jamais injecter une panne sur une ressource de production ou sans autorisation.