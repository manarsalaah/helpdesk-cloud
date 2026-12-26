#!/usr/bin/env bash
# Sonde HTTP "en direct" pour la demo (laisser tourner dans un onglet CloudShell).
#  - FRONT : GET /                    -> 200 si le frontend repond
#  - API   : POST /api/auth/login      -> 401 = backend + base OK ; 5xx = backend ou base en panne
# Interval API = 10 s (volontaire : 401 = erreur 4xx, trop frequent declencherait l'alarme 4xx).
set -u
REGION="${AWS_REGION:-us-east-1}"
PROJECT="${PROJECT_NAME:-helpdesk}"
DNS="${1:-$(aws elbv2 describe-load-balancers --region "$REGION" --names "${PROJECT}-public-alb" \
  --query 'LoadBalancers[0].DNSName' --output text)}"
echo "Sonde sur http://$DNS  (Ctrl+C pour arreter)"
printf '%-9s %-8s %s\n' HEURE FRONT API
i=0; api="-"
while true; do
  f="$(curl -s -m 3 -o /dev/null -w '%{http_code}' "http://$DNS/")"
  if (( i % 5 == 0 )); then
    api="$(curl -s -m 5 -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
      -d '{"email":"probe@helpdesk.local","password":"probe-probe-1"}' "http://$DNS/api/auth/login")"
  fi
  printf '%-9s %-8s %s\n' "$(date +%T)" "$f" "$api"
  i=$((i+1)); sleep 2
done
