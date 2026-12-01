# L5 — Persistance : RDS PostgreSQL et S3

## RDS
- PostgreSQL 16, instance `db.t3.micro` par défaut (à confirmer selon quotas AWS Academy).
- DB subnet group avec les deux sous-réseaux Data privés.
- `PubliclyAccessible: false`, chiffrement du stockage, Multi-AZ et sauvegarde automatique 7 jours.
- Groupe de sécurité RDS : entrée TCP/5432 depuis le SG backend uniquement.
- Identifiants générés par Secrets Manager ; aucune valeur de mot de passe n'est codée dans le dépôt.
- Politique de suppression : snapshot conservé.

## S3
- Bucket de pièces jointes privé, blocage complet de l'accès public, chiffrement SSE-S3, versioning.
- Politique refusant les requêtes non TLS.
- Le VPC Gateway Endpoint S3 du stack réseau permet aux sous-réseaux associés de joindre S3 sans passer par le NAT.

## Démonstration à réaliser
1. Vérifier l'endpoint RDS et `PubliclyAccessible=false`.
2. Vérifier que les deux sous-réseaux Data sont associés au DB subnet group.
3. Vérifier les sauvegardes automatiques et créer un snapshot manuel de démonstration.
4. Vérifier le bucket, le blocage public, le chiffrement et le versioning.
5. Tester l'accès S3 depuis une instance backend avec le rôle autorisé.
6. Pour une restauration, créer une nouvelle instance RDS depuis le snapshot puis basculer l'application vers son endpoint.

## Attention — intégration applicative
Le stack L5 crée la ressource S3 et la base RDS, mais l'API doit encore disposer d'une politique IAM autorisant les actions S3 nécessaires (`s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`) sur le bucket. Le profil Academy existant peut être administré par l'établissement et refuser cette modification. Le code backend actuel stocke encore les pièces jointes localement : l'activation réelle de S3 nécessite de remplacer ce stockage par `S3Client` et de tester le cycle upload/téléchargement. Ne pas présenter l'intégration S3 comme validée avant ce test.
