"""One bounded second attempt for public report URLs on transport errors only."""
from __future__ import annotations

import os
from pathlib import Path
from urllib.error import URLError
import socket
import ssl
import subprocess

from readers import Review


def failure(error):
    """Only return counters suitable for public logs. Never log addresses or exceptions."""
    reason = error.reason if isinstance(error,URLError) else error
    if isinstance(reason,(ssl.SSLCertVerificationError,ssl.CertificateError)):
        return 'certificate'
    if isinstance(reason,ssl.SSLError):
        return 'tls'
    if isinstance(reason,TimeoutError):
        return 'timeout'
    if isinstance(reason,socket.gaierror):
        return 'dns'
    if isinstance(reason,ConnectionResetError):
        return 'reset'
    return 'network'


def system_curl():
    # Do not use a tool from the checkout or the user's shell profile.
    if os.name=='nt':
        root = os.environ.get('SYSTEMROOT')
        return Path(root)/'System32/curl.exe' if root else None
    return Path('/usr/bin/curl')


def retry_https(url,limit,seconds,agent):
    """The caller has already checked this URL. No redirect, cookies, proxies or curlrc."""
    path = system_curl()
    if seconds<2 or not path or not path.is_absolute() or not path.is_file():
        raise Review('network')
    cmd = [str(path),'--disable','--silent','--globoff','--proto','=https','--noproxy','*',
           '--max-redirs','0','--user-agent',agent,'--header','Accept-Encoding: identity',
           '--connect-timeout',str(min(7,seconds)),'--max-time',str(seconds),'--max-filesize',str(limit),
           '--write-out',r'\n%{http_code}','--url',url]
    env = {k:v for k,v in os.environ.items() if k in {'SYSTEMROOT','WINDIR','LANG'}}
    try:
        with subprocess.Popen(cmd,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL,env=env) as proc:
            try:
                # Older curl versions may not enforce max-filesize on chunked transfers.
                raw = proc.stdout.read(limit+5)
                if len(raw)>limit+4:
                    raise Review('size')
                code = proc.wait(timeout=seconds+1)
            finally:
                if proc.poll() is None:
                    proc.kill()
    except subprocess.TimeoutExpired as exc:
        raise Review('timeout') from exc
    except OSError as exc:
        raise Review('network') from exc
    if code:
        raise Review({28:'timeout',63:'size'}.get(code,'network'))
    data,delimiter,status = raw.rpartition(b'\n')
    if not delimiter or status!=b'200':
        raise Review('access' if status in (b'401',b'403',b'429') else 'http')
    if not data or len(data)>limit:
        raise Review('size')
    return data
