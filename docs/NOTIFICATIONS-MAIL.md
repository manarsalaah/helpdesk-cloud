# Notifications par mail (SNS)

SES est bloque dans AWS Learner Lab : les notifications passent par un topic SNS
`<projet>-ticket-notifications` (cree par la stack l4-application).

- Client : mail a la creation du ticket puis a chaque changement d'etat (approuve, en cours, resolu).
- Technicien : mail a chaque assignation de ticket.
- Chaque utilisateur est abonne (protocole email) avec la filter policy `{"recipient":["<email>"]}` :
  il ne recoit que ses propres messages. L'abonnement est demande a la creation du compte et a la connexion.
- Chaque utilisateur doit confirmer UNE fois l'abonnement (lien "Confirm subscription" du mail AWS).
  Tant que ce n'est pas fait, aucune notification n'est livree.
- Variables backend : `SNS_TOPIC_ARN` (vide = notifications desactivees), `APP_URL` (lien dans les mails).
- Un echec d'envoi est seulement journalise (`journalctl -u helpdesk-backend`), il ne bloque jamais l'API.
- Les mails SNS sont en texte brut, avec un pied de page AWS "Unsubscribe".
- Activation : `CONFIRM_UPDATE=YES ./scripts/update-l4-notifications.sh`
