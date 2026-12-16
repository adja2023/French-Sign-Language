#!/usr/bin/env python3
"""Serveur HTTPS local pour LSF AI : TLS 1.2/1.3 avec certificat ECDSA P-256 et suites ECDHE.

    sh securite/make_ecc_cert.sh
    python3 securite/serve_https.py          # puis https://localhost:8443

Ajoute des en-têtes de sécurité (CSP, nosniff, Referrer-Policy, Permissions-Policy).
Le navigateur affichera un avertissement (certificat auto-signé) : c'est normal en local.
"""
import http.server, os, ssl, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8443

CSP = ("default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net; "
       "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; "
       "img-src 'self' data: blob: https:; media-src 'self' blob:; worker-src 'self' blob:; "
       "connect-src 'self' https://api.elix-lsf.fr https://dico.elix-lsf.fr https://cdn.jsdelivr.net https://storage.googleapis.com; "
       "frame-ancestors 'none'; base-uri 'self'; form-action 'self'")

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Permissions-Policy", "camera=(self), microphone=(), geolocation=()")
        self.send_header("Strict-Transport-Security", "max-age=31536000")
        super().end_headers()

ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.minimum_version = ssl.TLSVersion.TLSv1_2
ctx.set_ciphers("ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-ECDSA-CHACHA20-POLY1305")  # TLS 1.2 ; TLS 1.3 gère ses propres suites
ctx.load_cert_chain(os.path.join(HERE, "cert.pem"), os.path.join(HERE, "key.pem"))
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
print(f"LSF AI en HTTPS (ECDSA P-256) : https://localhost:{PORT}  — Ctrl+C pour arrêter")
srv.serve_forever()
