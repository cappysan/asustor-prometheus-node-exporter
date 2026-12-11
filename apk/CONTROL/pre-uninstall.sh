#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
. /usr/local/AppCentral/cappysan-prometheus-node-exporter/.env.install
cd ${APKG_PKG_DIR:-/nonexistent} || exit 1
. ${APKG_PKG_DIR}/env

# Upgrade
# =======
# The package folder is recreated: keep web.yml, moved back on start, cf: start-hook.sh
if test "x${APKG_PKG_STATUS}" = "xupgrade" && test -f ${APKG_PKG_DIR}/web.yml; then
  cp -f ${APKG_PKG_DIR}/web.yml /tmp/prometheus-node-exporter-web.yml
fi

# Clean
# =====
if test "x${APKG_PKG_STATUS}" != "xupgrade"; then
  # Remove the certbot deploy hook
  logger "[${WHAT}] Removing certbot deploy hook..."
  /usr/local/bin/python3 ${APKG_PKG_DIR}/CONTROL/settings.py certbot-unregister
fi

# ------------------------------------------------------------------------------
exit 0
