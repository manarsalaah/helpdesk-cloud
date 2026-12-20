# Notifications par mail (SES)

- Client : mail a la creation du ticket puis a chaque changement d'etat (approuve, en cours, resolu).
- Technicien : mail a chaque assignation de ticket.
- Variables backend : `MAIL_FROM` (expediteur SES verifie, vide = mails desactives), `APP_URL` (lien dans les mails).
- SES en sandbox : expediteur ET destinataires doivent etre verifies
  (`aws ses verify-email-identity --region us-east-1 --email-address <adresse>`).
- Un echec d'envoi est seulement journalise (`journalctl -u helpdesk-backend`), il ne bloque jamais l'API.
- Activation : `MAIL_FROM=<adresse> CONFIRM_UPDATE=YES ./scripts/update-l4-mail.sh`
