#!/bin/sh
# Node Exporter UI CGI
# SPDX-License-Identifier: MIT

BODY=""
if [ "$REQUEST_METHOD" = "POST" ] && [ -n "$CONTENT_LENGTH" ] && [ "$CONTENT_LENGTH" -gt 0 ]; then
    BODY=$(dd bs=1 count="$CONTENT_LENGTH" 2>/dev/null)
fi

ALL_PARAMS="${QUERY_STRING}&${BODY}"

urldecode() {
    echo "$1" | awk 'BEGIN{
        for (i=0; i<256; i++) chr[sprintf("%02X", i)] = sprintf("%c", i)
    }
    {
        gsub(/\+/, " ")
        out = ""
        while (match($0, /%[0-9A-Fa-f][0-9A-Fa-f]/)) {
            out = out substr($0, 1, RSTART-1) chr[toupper(substr($0, RSTART+1, 2))]
            $0 = substr($0, RSTART+RLENGTH)
        }
        print out $0
    }'
}

get_param() {
    raw=$(echo "$ALL_PARAMS" | tr '&' '\n' | grep "^${1}=" | head -1 | cut -d= -f2-)
    urldecode "$raw"
}

ACT=$(get_param act)
TAB=$(get_param tab)

respond() {
    printf 'Content-Type: application/json\r\n\r\n'
    printf '%s' "$1"
}

CFG_DIR="/share/Configuration/prometheus-node-exporter"
if [ -n "$APKG_CFG_DIR" ]; then CFG_DIR="$APKG_CFG_DIR"; fi
ENV_FILE="${CFG_DIR}/.env"
WEB_YML="${CFG_DIR}/web.yml"

find_python() {
    for P in python3 python /usr/local/bin/python3 /usr/bin/python3 /usr/bin/python; do
        if command -v "$P" >/dev/null 2>&1; then echo "$P"; return; fi
    done
}

case "$ACT" in

    get)
        PYTHON=$(find_python)
        if [ -z "$PYTHON" ]; then
            respond '{"success":false,"error_code":500,"error_msg":"No python interpreter found"}'
            exit 0
        fi

        case "$TAB" in
            settings)
                export _ENV_FILE="$ENV_FILE"
                RESULT=$("$PYTHON" - << 'PYEOF'
import json, os, re

path = os.environ.get('_ENV_FILE', '')

def parse(path):
    data = {}
    try:
        with open(path) as f:
            for line in f:
                line = line.rstrip('\n')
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

d = parse(path)

result = {
    'success':        True,
    'listen_address': d.get('LISTEN_ADDRESS', '0.0.0.0:9100'),
    'cmdline_append': d.get('CMDLINE_APPEND', '--no-collector.infiniband --no-collector.wifi --log.level=warn --runtime.gomaxprocs=2')
}
print(json.dumps(result))
PYEOF
)
                printf 'Content-Type: application/json\r\n\r\n'
                printf '%s' "$RESULT"
                ;;

            configuration)
                export _WEB_YML="$WEB_YML"
                RESULT=$("$PYTHON" - << 'PYEOF'
import json, os
path = os.environ.get('_WEB_YML', '')
try:
    with open(path) as f:
        content = f.read()
except Exception:
    content = ''
print(json.dumps({'success': True, 'web_yml': content}))
PYEOF
)
                printf 'Content-Type: application/json\r\n\r\n'
                printf '%s' "$RESULT"
                ;;

            *)
                respond '{"success":true}'
                ;;
        esac
        ;;

    set)
        PYTHON=$(find_python)
        if [ -z "$PYTHON" ]; then
            respond '{"success":false,"error_code":500,"error_msg":"No python interpreter found"}'
            exit 0
        fi
        mkdir -p "$CFG_DIR"

        case "$TAB" in
            settings)
                LISTEN_V=$(get_param listen_address)
                CMDLINE_V=$(get_param cmdline_append)

                export _ENV_FILE="$ENV_FILE"
                export _LISTEN="$LISTEN_V"
                export _CMDLINE="$CMDLINE_V"

                "$PYTHON" - << 'PYEOF'
import os, re

path = os.environ.get('_ENV_FILE', '')

updates = {
    'LISTEN_ADDRESS': os.environ.get('_LISTEN', '0.0.0.0:9100'),
    'CMDLINE_APPEND': os.environ.get('_CMDLINE', '--no-collector.infiniband --no-collector.wifi --log.level=warn --runtime.gomaxprocs=2'),
}

try:
    with open(path) as f:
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

with open(path, 'w') as f:
    f.writelines(out)
PYEOF
                chmod 640 "$ENV_FILE" 2>/dev/null

                respond '{"success":true}'
                ;;

            configuration)
                WEB_YML_CONTENT=$(get_param web_yml)
                export _WEB_YML="$WEB_YML"
                export _WEB_YML_CONTENT="$WEB_YML_CONTENT"
                "$PYTHON" - << 'PYEOF'
import os
path = os.environ.get('_WEB_YML', '')
content = os.environ.get('_WEB_YML_CONTENT', '')
with open(path, 'w') as f:
    f.write(content)
PYEOF
                chmod 640 "$WEB_YML" 2>/dev/null
                respond '{"success":true}'
                ;;

            *)
                respond '{"success":true}'
                ;;
        esac
        ;;

    restart)
        /usr/local/AppCentral/cappysan-prometheus-node-exporter/CONTROL/start-stop.sh restart >/dev/null 2>&1 &
        respond '{"success":true}'
        ;;

    *)
        respond '{"success":false,"error_code":400,"error_msg":"Unknown action"}'
        ;;
esac
exit 0
