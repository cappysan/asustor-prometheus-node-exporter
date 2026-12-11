#!/usr/local/bin/python3
# Node Exporter UI CGI
# SPDX-License-Identifier: MIT
import json
import os
import subprocess
import sys
from urllib.parse import parse_qs

sys.path.insert(0, '/usr/local/AppCentral/cappysan-prometheus-node-exporter/CONTROL')
import settings  # noqa: E402

START_STOP = '/usr/local/AppCentral/cappysan-prometheus-node-exporter/CONTROL/start-stop.sh'
PID_FILE   = '/var/run/prometheus-node-exporter.pid'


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


# Uptime
# ======
def daemon_uptime():
    """Seconds since the daemon started, or -1 when it is not running."""
    try:
        with open(PID_FILE) as f:
            pid = f.read().strip()
        if not pid.isdigit():
            return -1
        with open('/proc/{}/stat'.format(pid)) as f:
            # The command name may contain spaces: split after the closing parenthesis.
            start_ticks = int(f.read().rsplit(')', 1)[1].split()[19])
        with open('/proc/uptime') as f:
            sys_uptime = float(f.read().split()[0])
        return max(0, int(sys_uptime - start_ticks / os.sysconf('SC_CLK_TCK')))
    except Exception:
        return -1


# Settings
# ========
def get_settings():
    return {
        'success':  True,
        'set':      settings.get_set(),
        'defaults': settings.DEFAULTS,
        'tls':      settings.get_all()['tls'],
        'uptime':   daemon_uptime(),
    }


def set_settings(params):
    # Only the settings of the applied tab are sent
    for key in ('rl_interval', 'rl_burst'):
        if key in params and params[key] and not params[key].isdigit():
            return {'success': False, 'error_msg': 'Invalid value: %s' % key}

    updates = {key: params[key] for key in settings.DEFAULTS if key in params}
    if 'tls' in params:
        updates['tls'] = 'true' if params['tls'] == '1' else 'false'
    settings.set_values(updates)
    return {'success': True}


def run(action):
    subprocess.Popen([START_STOP, action], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
    return {'success': True}


PARAMS = get_params()
ACT = param(PARAMS, 'act')

# An error is returned to the UI, which would otherwise wait for an answer
try:
    if ACT == 'get':
        respond(get_settings())

    elif ACT == 'set':
        respond(set_settings(PARAMS))

    elif ACT == 'restart':
        respond(run(ACT))

    elif ACT == 'status':
        respond({'success': True, 'uptime': daemon_uptime()})

    else:
        respond({'success': False, 'error_code': 400, 'error_msg': 'Unknown action'})
except Exception as e:
    respond({'success': False, 'error_msg': '%s: %s' % (type(e).__name__, e)})
