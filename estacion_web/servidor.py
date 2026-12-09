# Servidor local de la Estacion de programacion (http://localhost:8090).
# Igual que "python -m http.server", pero sin cache: si cambias un archivo, basta recargar la pagina.
import functools, http.server, os, sys

class SinCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

carpeta = os.path.dirname(os.path.abspath(__file__))
puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
manejador = functools.partial(SinCache, directory=carpeta)
print(f'Estacion de programacion en http://localhost:{puerto}  (Ctrl+C para cerrar)')
http.server.ThreadingHTTPServer(('127.0.0.1', puerto), manejador).serve_forever()
