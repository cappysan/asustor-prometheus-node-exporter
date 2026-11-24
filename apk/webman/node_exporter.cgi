#!/usr/local/bin/python3
# Node Exporter UI CGI
# SPDX-License-Identifier: MIT
import json
import os
import re
import subprocess
import sys
from urllib.parse import parse_qs

CFG_DIR = os.environ.get('APKG_CFG_DIR') or '/share/Configuration/prometheus-node-exporter'
ENV_FILE = os.path.join(CFG_DIR, '.env')
WEB_YML = os.path.join(CFG_DIR, 'web.yml')

START_STOP = '/usr/local/AppCentral/cappysan-prometheus-node-exporter/CONTROL/start-stop.sh'

DEFAULT_LISTEN_ADDRESS = '0.0.0.0:9100'
DEFAULT_RL_INTERVAL = 1
DEFAULT_RL_BURST = 10


def get_params():
    body = ''
    if os.environ.get('REQUEST_METHOD') == 'POST':
        try:
            length = int(os.environ.get('CONTENT_LENGTH', 0))
        except ValueError:
            length = 0
        if length > 0:
            body = sys.stdin.read(length)
    query = os.environ.get('QUERY_STRING', '')
    params = parse_qs(query + '&' + body, keep_blank_values=True)
    return {k: v[0] for k, v in params.items()}


def param(params, name, default=''):
    return params.get(name, default)


def respond(data):
    print('Content-Type: application/json\r\n\r\n', end='')
    print(json.dumps(data), end='', flush=True)


def read_env(path):
    data = {}
    try:
        with open(path) as f:
            for line in f:
                s = line.strip()
                if not s or s.startswith('#'):
                    continue
                m = re.match(r'^\s*export\s+([A-Za-z0-9_]+)\s*=\s*(.*)$', line)
                if not m:
                    m = re.match(r'^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$', line)
                if m:
                    key = m.group(1)
                    val = m.group(2).strip().strip("'").strip('"')
                    data[key] = val
    except Exception:
        pass
    return data


# --- get handlers ---------------------------------------------------------

def get_settings():
    d = read_env(ENV_FILE)
    return {
        'success': True,
        'listen_address': d.get('LISTEN_ADDRESS', DEFAULT_LISTEN_ADDRESS),
    }


def get_web_configuration():
    try:
        with open(WEB_YML) as f:
            content = f.read()
    except Exception:
        content = ''

    tls_section = bool(re.search(r'(?m)^tls_server_config:', content))
    cert_uncommented = bool(re.search(r'(?m)^[ \t]+cert_file:', content))
    key_uncommented = bool(re.search(r'(?m)^[ \t]+key_file:', content))
    tls_enabled = tls_section and cert_uncommented and key_uncommented

    rl_interval = DEFAULT_RL_INTERVAL
    m = re.search(r'(?m)^\s*interval:\s*"?(\d+)', content)
    if m:
        rl_interval = int(m.group(1))

    rl_burst = DEFAULT_RL_BURST
    m = re.search(r'(?m)^\s*burst:\s*(\d+)', content)
    if m:
        rl_burst = int(m.group(1))

    return {'success': True, 'tls_enabled': tls_enabled, 'rl_interval': rl_interval, 'rl_burst': rl_burst}


# --- set handlers ----------------------------------------------------------

def set_settings(params):
    os.makedirs(CFG_DIR, exist_ok=True)

    # Only the listen address is managed here; other values are preserved.
    updates = {
        'LISTEN_ADDRESS': param(params, 'listen_address') or DEFAULT_LISTEN_ADDRESS,
    }

    try:
        with open(ENV_FILE) as f:
            lines = f.readlines()
    except Exception:
        lines = []

    seen = set()

    def render(key, val):
        return '%s="%s"\n' % (key, val)

    out = []
    for line in lines:
        m = re.match(r'^\s*([A-Za-z0-9_]+)\s*=', line)
        if m and m.group(1) in updates:
            key = m.group(1)
            out.append(render(key, updates[key]))
            seen.add(key)
        else:
            out.append(line)

    for key, val in updates.items():
        if key not in seen:
            if out and not out[-1].endswith('\n'):
                out[-1] = out[-1] + '\n'
            out.append(render(key, val))

    with open(ENV_FILE, 'w') as f:
        f.writelines(out)
    try:
        os.chmod(ENV_FILE, 0o640)
    except Exception:
        pass

    return {'success': True}


def set_web_configuration(params):
    os.makedirs(CFG_DIR, exist_ok=True)

    tls_enabled = param(params, 'tls_enabled', '1') == '1'
    try:
        rl_interval = int(param(params, 'rl_interval', str(DEFAULT_RL_INTERVAL)))
    except ValueError:
        rl_interval = DEFAULT_RL_INTERVAL
    try:
        rl_burst = int(param(params, 'rl_burst', str(DEFAULT_RL_BURST)))
    except ValueError:
        rl_burst = DEFAULT_RL_BURST

    try:
        with open(WEB_YML) as f:
            content = f.read()
    except Exception:
        content = ''

    # Previous versions shipped a commented-out tls_server_config section.
    if tls_enabled:
        content = re.sub(r'(?m)^#[ \t]*tls_server_config:', 'tls_server_config:', content)

    def toggle_tls_line(content, key, enabled):
        pattern = re.compile(r'(?m)^([ \t]*)#?([ \t]*)(' + re.escape(key) + r':[ \t]*.+)$')

        def replacer(m):
            indent = m.group(1) + m.group(2)
            rest = m.group(3)
            return indent + rest if enabled else indent + '# ' + rest

        return pattern.sub(replacer, content)

    content = toggle_tls_line(content, 'cert_file', tls_enabled)
    content = toggle_tls_line(content, 'key_file', tls_enabled)

    content = re.sub(
        r'(?m)^(\s*interval:\s*)"?\d+s?"?',
        lambda m: m.group(1) + ('"%ds"' % rl_interval if rl_interval > 0 else '"0"'),
        content,
    )
    content = re.sub(
        r'(?m)^(\s*burst:\s*)\d+',
        lambda m: m.group(1) + str(rl_burst),
        content,
    )

    with open(WEB_YML, 'w') as f:
        f.write(content)
    try:
        os.chmod(WEB_YML, 0o640)
    except Exception:
        pass

    return {'success': True}


def restart():
    subprocess.Popen([START_STOP, 'restart'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
    return {'success': True}


GET_HANDLERS = {
    'settings': get_settings,
    'web-configuration': get_web_configuration,
}

SET_HANDLERS = {
    'settings': set_settings,
    'web-configuration': set_web_configuration,
}


PARAMS = get_params()
ACT = param(PARAMS, 'act')
TAB = param(PARAMS, 'tab')

if ACT == 'get':
    respond(GET_HANDLERS[TAB]() if TAB in GET_HANDLERS else {'success': True})

elif ACT == 'set':
    respond(SET_HANDLERS[TAB](PARAMS) if TAB in SET_HANDLERS else {'success': True})

elif ACT == 'restart':
    respond(restart())

else:
    respond({'success': False, 'error_code': 400, 'error_msg': 'Unknown action'})
