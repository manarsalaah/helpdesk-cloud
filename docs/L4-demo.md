# L4 — Équilibrage de charge et haute disponibilité

## Objectif
- ALB public réparti sur les deux sous-réseaux publics.
- CloudFront comme point d'entrée HTTPS public ; l'origine est l'ALB public.
- ASG frontend (Next.js) dans les deux sous-réseaux frontend.
- ALB interne dans les deux sous-réseaux dédiés.
- ASG backend (NestJS) dans les deux sous-réseaux backend.
- Les groupes de sécurité limitent chaque couche à la couche précédente.

## Ressources IaC
`infra/l4-application.yaml` crée les deux ALB, les Target Groups, listeners HTTP, Launch Templates, ASG (min=2, desired=2, max=4) et CloudFront.

## Vérifications après déploiement
1. Vérifier `describe-target-health` pour les deux Target Groups : les cibles doivent devenir `healthy`.
2. Ouvrir l'URL CloudFront fournie en sortie de pile.
3. Dans EC2 > Auto Scaling Groups, supprimer une instance frontend de test ; constater le remplacement automatique.
4. Refaire le test sur une instance backend.
5. Vérifier que les instances n'ont pas d'IP publique et qu'elles sont réparties sur les deux AZ.

## Limites à connaître
- Le listener interne est HTTP/80 dans ce socle de démonstration. Pour un environnement de production, ajouter un certificat ACM privé et passer en HTTPS.
- L'ALB public n'accepte que la prefix list CloudFront si celle-ci a été détectée par le déploiement. Vérifier la règle d'entrée du SG avant d'ouvrir le site.
- Le déploiement des instances télécharge le dépôt GitHub public et installe les dépendances au démarrage : ce mécanisme est pédagogique, pas un pipeline CI/CD robuste.
- Les ASG sont configurés sur deux AZ ; l'AMI et le profil `LabInstanceProfile` doivent être disponibles dans le compte.
