#!/usr/bin/env python3
"""Lance LSF AI en local : python lancer.py  (puis http://localhost:8000).
Port fixe 8000 : le navigateur range vos enregistrements PAR ADRESSE ET PORT, ne changez pas de port.
Aucun cache : les pages sont toujours à jour."""
import http.server, os, socketserver, sys, threading, webbrowser

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
    def log_message(self, *a):
        pass

socketserver.TCPServer.allow_reuse_address = True
try:
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), Handler)
except OSError:
    sys.exit(f"Le port {PORT} est déjà utilisé (un autre serveur LSF AI tourne peut-être). Fermez-le puis relancez.")
url = f"http://localhost:{PORT}"
print(f"LSF AI est lancé : {url}\nLaissez cette fenêtre ouverte. Ctrl+C pour arrêter.")
threading.Timer(1.0, lambda: webbrowser.open(url)).start()
try:
    srv.serve_forever()
except KeyboardInterrupt:
    print("Arrêt.")
