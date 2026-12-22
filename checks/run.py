"""Start the comparison builds on separate, temporary loopback ports."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from pathlib import Path
import subprocess,sys

class Files(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.mp3':'audio/mpeg'}
    def log_message(self,*args):
        pass

servers=[]
try:
    previous='highlands' if len(sys.argv)>1 and sys.argv[1] in ('pacing','glide-camera') else 'relics'
    if len(sys.argv)>1 and sys.argv[1] in ('route','stress','stride-camera'): previous='glide'
    if len(sys.argv)>1 and sys.argv[1] in ('flow-route','flow-stress','flow-camera','profile','parity','flow-load'): previous='stride'
    if len(sys.argv)>1 and sys.argv[1].startswith('pace-'): previous='flow'
    if len(sys.argv)>1 and sys.argv[1].startswith('pace3-'): previous='pace2'
    if len(sys.argv)>1 and sys.argv[1].startswith('pace4-'): previous='pace3'
    if len(sys.argv)>1 and sys.argv[1].startswith('pace5-'): previous='pace4'
    for folder in [f'../{previous}/wilds','wilds']:
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Files,directory=str(Path(folder).resolve())))
        servers.append(server)
        Thread(target=server.serve_forever,daemon=True).start()
    subprocess.run(['node','checks/'+(sys.argv[1] if len(sys.argv)>1 else 'compare')+'.cjs',*[str(s.server_port) for s in servers]],check=True)
finally:
    for server in servers:
        server.shutdown()
        server.server_close()
