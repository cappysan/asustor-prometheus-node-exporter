#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
# ------------------------------------------------------------------------------
. /usr/local/AppCentral/cappysan-prometheus-node-exporter/.env.install
cd ${APKG_PKG_DIR:-/nonexistent} || exit 1
. ${APKG_PKG_DIR}/env


# Certificate
# ===========
# Create a chain key just for node exporter
# cf: start-stop.sh
#
# The TLS certificate is read on each connection, so refreshing these files
# is enough to reload the certificate.
cat /usr/builtin/etc/certificate/ssl.pem \
    /usr/builtin/etc/certificate/ssl.crt   > /usr/local/AppCentral/cappysan-prometheus-node-exporter/ssl.crt
cp -f /usr/builtin/etc/certificate/ssl.key /usr/local/AppCentral/cappysan-prometheus-node-exporter/ssl.key
chmod 600 /usr/local/AppCentral/cappysan-prometheus-node-exporter/ssl.key
chown ${APKG_USER}:${APKG_GROUP} /usr/local/AppCentral/cappysan-prometheus-node-exporter/ssl.key

exit 0
