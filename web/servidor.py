# Servidor local de la Estacion de programacion (http://localhost:8090).
# Igual que "python -m http.server", pero sin cache: si cambias un archivo, basta recargar la pagina.
#
#   python servidor.py [puerto] [--abrir]
#     --abrir   cuando el servidor ya esta escuchando, abre la pagina en Chrome o Edge (Web Serial, para
#               conectar el robot, solo funciona en ellos); si no estan, en el navegador predeterminado.
#               Lo usa INICIAR.bat.
import sys

if sys.version_info < (3, 7):
    print('Esta estacion necesita Python 3.7 o mas nuevo (tienes %d.%d).' % sys.version_info[:2])
    print('Instala uno nuevo desde https://www.python.org/downloads/')
    sys.exit(1)

import functools, http.server, os, shutil, subprocess, threading, webbrowser

class SinCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Servidor(http.server.ThreadingHTTPServer):
    # En Windows, con reuso de direccion dos servidores pueden escuchar el mismo puerto sin error:
    # se desactiva, para que un puerto ocupado se detecte (y se avise) en vez de quedar en silencio.
    allow_reuse_address = os.name != 'nt'


def abrir_navegador(url):
    """Chrome o Edge si estan instalados (los unicos con Web Serial); si no, el predeterminado."""
    if os.name == 'nt':
        pf, pf86, local = os.environ.get('ProgramFiles', ''), os.environ.get('ProgramFiles(x86)', ''), os.environ.get('LOCALAPPDATA', '')
        candidatos = [
            os.path.join(pf, r'Google\Chrome\Application\chrome.exe'),
            os.path.join(pf86, r'Google\Chrome\Application\chrome.exe'),
            os.path.join(local, r'Google\Chrome\Application\chrome.exe'),
            os.path.join(pf86, r'Microsoft\Edge\Application\msedge.exe'),
            os.path.join(pf, r'Microsoft\Edge\Application\msedge.exe'),
        ]
    else:
        candidatos = [shutil.which(n) or '' for n in ('google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge')]
    for exe in candidatos:
        if exe and os.path.isfile(exe):
            try:
                subprocess.Popen([exe, url])
                return
            except OSError:
                pass
    print('No se encontro Chrome ni Edge: se abre el navegador predeterminado.')
    print('Para conectar el robot, copia la direccion en Chrome o Edge.')
    webbrowser.open(url)


carpeta = os.path.dirname(os.path.abspath(__file__))
args = [a for a in sys.argv[1:] if not a.startswith('--')]
abrir = '--abrir' in sys.argv
puerto = int(args[0]) if args else 8090
url = f'http://localhost:{puerto}'
manejador = functools.partial(SinCache, directory=carpeta)

try:
    servidor = Servidor(('127.0.0.1', puerto), manejador)
except OSError:
    print(f'El puerto {puerto} esta ocupado: puede que la estacion ya este abierta en otra ventana,')
    print('o que otro programa lo este usando.')
    if abrir:
        print(f'Se intenta abrir {url} igual.')
        abrir_navegador(url)
    sys.exit(1)

print(f'Estacion de programacion en {url}')
print('Deja esta ventana abierta mientras usas la web (Ctrl+C o cerrarla la apaga).')
if abrir:
    threading.Timer(0.3, abrir_navegador, [url]).start()   # ya esta escuchando: la pagina carga al primer intento
try:
    servidor.serve_forever()
except KeyboardInterrupt:
    print('Estacion cerrada.')
