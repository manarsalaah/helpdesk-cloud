# Validation technique et points restant à faire

## Vérifications statiques réalisées lors de la préparation du ZIP
- Inventaire des fichiers du dépôt source.
- Contrôle de cohérence des exports CloudFormation entre les stacks existants et les nouveaux stacks.
- Contrôle de syntaxe YAML à effectuer localement avec `cfn-lint` avant déploiement.

## Points à traiter avant production / soutenance finale
1. Adapter le SG public pour n'autoriser que CloudFront ; si la prefix list est absente, l'ALB n'est volontairement pas accessible publiquement.
2. Valider la disponibilité des tailles EC2/RDS et des ressources CloudFront/NAT dans AWS Academy.
3. Le profil `LabInstanceProfile` doit disposer de `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` pour le bucket ciblé. Le template n'attache pas de politique au rôle Academy géré.
4. Remplacer le stockage local Multer par S3 dans le backend et vérifier l'autorisation du ticket avant upload.
5. Le backend doit récupérer les identifiants RDS depuis Secrets Manager via SDK/instance role ; le template L4 utilise des variables d'environnement statiques de démonstration et doit être raccordé au secret L5 avant un déploiement réellement fonctionnel.
6. Ajouter migrations TypeORM, retirer les comptes/mots de passe de démonstration, verrouiller CORS, vérifier les rôles/propriétaires sur les tickets et ajouter des tests.
7. Le frontend fourni est un portail de présentation minimal ; les écrans de connexion/tickets doivent être raccordés à l'API pour une application métier complète.
8. Le listener interne est HTTP. Ajouter TLS/ACM et une politique de cache CloudFront adaptée avant production.

`cfn-lint` et un déploiement réel sont les validations nécessaires. La présence de templates dans le ZIP ne signifie pas que les ressources ont été créées ou testées dans le compte AWS.
