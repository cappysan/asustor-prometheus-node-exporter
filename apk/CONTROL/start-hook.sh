#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
# ------------------------------------------------------------------------------
. /usr/local/AppCentral/cappysan-prometheus-node-exporter/.env.install
cd ${APKG_PKG_DIR:-/nonexistent} || exit 1
. ${APKG_PKG_DIR}/env


# Configuration
# =============
# web.yml, in the package folder: kept in /tmp during an upgrade, cf: pre-uninstall.sh
upgrade_web=/tmp/prometheus-node-exporter-web.yml
if test -f "${upgrade_web}"; then
  mv -f "${upgrade_web}" ${APKG_PKG_DIR}/web.yml
fi

# web.yml: created from web.yml.dist when missing, then edited by the ADM application.
# default, written in the package folder from the settings of the ADM application
# (/usr/etc/cappysan.conf, section [NODE_EXPORTER]), cf: CONTROL/settings.py
/usr/local/bin/python3 ${APKG_PKG_DIR}/CONTROL/settings.py secure
/usr/local/bin/python3 ${APKG_PKG_DIR}/CONTROL/settings.py init || {
  logger "[${WHAT}] Error: could not create the web configuration."
  exit 1
}
chown ${APKG_USER}:root ${APKG_PKG_DIR}/web.yml
chmod 640 ${APKG_PKG_DIR}/web.yml
/usr/local/bin/python3 ${APKG_PKG_DIR}/CONTROL/settings.py write || {
  logger "[${WHAT}] Error: could not write the configuration."
  exit 1
}


# Certbot
# =======
# Deploy hook, restarts Node Exporter when the certificate is renewed
/usr/local/bin/python3 ${APKG_PKG_DIR}/CONTROL/settings.py certbot-register


# Certificate
# ===========
# Copy of the default certificate of the NAS, readable by the prometheus user.
# Rebuilt at each start, so also by the certbot deploy hook, which restarts.
# The TLS certificate is read on each connection, so refreshing these files is
# enough to use a renewed certificate.
# The certificate and its chain: ssl.crt, then chain.crt (when present).
as_cert=/usr/builtin/etc/certificate
cat ${as_cert}/ssl.crt ${as_cert}/chain.crt > ${APKG_PKG_DIR}/ssl.crt 2>/dev/null
cp -f ${as_cert}/ssl.key ${APKG_PKG_DIR}/ssl.key
chmod 644 ${APKG_PKG_DIR}/ssl.crt
chmod 600 ${APKG_PKG_DIR}/ssl.key
chown ${APKG_USER}:${APKG_GROUP} ${APKG_PKG_DIR}/ssl.crt ${APKG_PKG_DIR}/ssl.key

exit 0
