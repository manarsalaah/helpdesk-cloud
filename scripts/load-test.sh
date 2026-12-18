#!/usr/bin/env bash
set -Eeuo pipefail

URL="${BASE_URL:-}"
COUNT="${REQUEST_COUNT:-100}"
CONCURRENCY="${CONCURRENCY:-5}"
MAX_COUNT=500
MAX_CONCURRENCY=10

die() { printf 'ERREUR: %s\n' "$*" >&2; exit 1; }
[[ -n "$URL" ]] || die "Définissez BASE_URL, par exemple http://DNS-ALB."
[[ "$URL" =~ ^https?://[^/[:space:]]+(/[^[:space:]]*)?$ ]] || die "BASE_URL doit être une URL http:// ou https:// valide."
[[ "$COUNT" =~ ^[1-9][0-9]*$ ]] || die "REQUEST_COUNT doit être un entier positif."
[[ "$CONCURRENCY" =~ ^[1-9][0-9]*$ ]] || die "CONCURRENCY doit être un entier positif."
(( COUNT <= MAX_COUNT )) || die "Limite de sécurité: REQUEST_COUNT maximum = $MAX_COUNT."
(( CONCURRENCY <= MAX_CONCURRENCY )) || die "Limite de sécurité: CONCURRENCY maximum = $MAX_CONCURRENCY."

HEALTH_URL="${URL%/}/health"
if command -v hey >/dev/null 2>&1; then
  TOOL="hey"
elif command -v ab >/dev/null 2>&1; then
  TOOL="ab"
else
  die "Installez hey ou ApacheBench (ab)."
fi

cat <<EOF
Test de charge léger — HelpDesk Cloud
Cible: $HEALTH_URL
Requêtes: $COUNT
Concurrence: $CONCURRENCY
Outil: $TOOL
Ce test génère du trafic et peut entraîner des coûts.
EOF
read -r -p "Tapez TEST pour continuer: " answer
[[ "$answer" == "TEST" ]] || { echo "Test annulé."; exit 0; }

if [[ "$TOOL" == "hey" ]]; then
  hey -n "$COUNT" -c "$CONCURRENCY" "$HEALTH_URL"
else
  ab -n "$COUNT" -c "$CONCURRENCY" "$HEALTH_URL"
fi
