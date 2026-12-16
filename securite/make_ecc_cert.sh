#!/bin/sh
# Génère une clé ECDSA P-256 (courbe prime256v1) et un certificat auto-signé pour localhost.
# Usage : sh securite/make_ecc_cert.sh   (crée securite/key.pem et securite/cert.pem, valables 30 jours)
set -e
cd "$(dirname "$0")"
openssl ecparam -name prime256v1 -genkey -noout -out key.pem
openssl req -new -x509 -key key.pem -out cert.pem -days 30 -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
openssl x509 -in cert.pem -noout -text | grep -E "Public Key Algorithm|ASN1 OID|Signature Algorithm" | sort -u
echo "OK : securite/key.pem + securite/cert.pem (ECDSA P-256)"
