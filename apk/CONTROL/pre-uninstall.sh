#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
. /usr/local/AppCentral/cappysan-prometheus-node-exporter/.env.install
cd ${APKG_PKG_DIR:-/nonexistent} || exit 1
if test -f ${APKG_PKG_DIR}/env; then
  . ${APKG_PKG_DIR}/env
fi

# Change the permissions before keeping the configuration
if test "x${APKG_PKG_STATUS}" != "xupgrade"; then
  chown -R admin:root ${APKG_CFG_DIR}
fi

# Clean
# =====
if test "x${APKG_PKG_STATUS}" != "xupgrade"; then
  # Remove certbot renewal hook
  logger "[${WHAT}] Removing certbot renewal hook..."
  rm -f /share/Configuration/certbot/letsencrypt/renewal-hooks/deploy/15-prometheus-node-exporter
  rm -f /share/Configuration/prometheus-node-exporter/deps.d/certbot/renewal-hooks/deploy/15-prometheus-node-exporter
fi

# ------------------------------------------------------------------------------
exit 0
