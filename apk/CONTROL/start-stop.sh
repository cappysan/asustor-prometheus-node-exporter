#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
# ------------------------------------------------------------------------------
. /usr/local/AppCentral/cappysan-prometheus-node-exporter/.env.install
cd ${APKG_PKG_DIR:-/nonexistent} || exit 1
if test -f ${APKG_PKG_DIR}/env; then
  . ${APKG_PKG_DIR}/env
fi
# ------------------------------------------------------------------------------
export PID_FILE=/var/run/prometheus-node-exporter.pid
export WEBCONFIG_FILE=${APKG_PKG_DIR}/etc/web.yml

case $1 in
  start)
    logger "[${WHAT}] Starting daemon..."
    touch "${APKG_PKG_DIR}/active"
    ./CONTROL/start-hook.sh || exit 1
    # LISTEN_ADDRESS, CMDLINE_APPEND, written by the start hook
    . ${APKG_PKG_DIR}/etc/env
    start-stop-daemon -S -b -m -p ${PID_FILE} -c ${APKG_USER}:nogroup -x "${APKG_PKG_DIR}/prometheus-node-exporter" -- \
       --web.listen-address=${LISTEN_ADDRESS} \
       --web.config.file="${WEBCONFIG_FILE}" \
       ${CMDLINE_APPEND}
    ;;

  stop)
    logger "[${WHAT}] Stopping daemon..."
    rm -f "${APKG_PKG_DIR}/active"
    if test -f ${PID_FILE}; then
      start-stop-daemon -K -p ${PID_FILE}
      rm -f ${PID_FILE}
    fi
    ;;

  restart)
    ./CONTROL/start-stop.sh stop
    ./CONTROL/start-stop.sh start
    ;;

  *)
    echo "usage: $0 {start|stop|restart}"
    exit 1
    ;;
esac

exit 0
