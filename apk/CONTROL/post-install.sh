#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
# ------------------------------------------------------------------------------
# Save variables
APKG_PKG_DIR=/usr/local/AppCentral/${APKG_PKG_NAME}
APKG_PKG_SHORT_VER="${APKG_PKG_VER%-*}"
export APKG_PKG_VER APKG_PKG_SHORT_VER
env | grep APKG | grep -v APKG_PKG_STATUS \
  | grep -v " " | sort > ${APKG_PKG_DIR}/.env.install
# ------------------------------------------------------------------------------

cd ${APKG_PKG_DIR:-/nonexistent} || exit 1
if test -f ${APKG_PKG_DIR}/env; then
  . ${APKG_PKG_DIR}/env
fi

# Permissions
# ===========
# Ensure permissions are limited to root user for the application folder.
chown -R root:root ${APKG_PKG_DIR}


# User
# ====
if ! id "${APKG_USER}" >/dev/null 2>&1; then
  useradd -r -M -s /sbin/nologin -d ${APKG_PKG_DIR} -g ${APKG_GROUP} ${APKG_USER}
fi


# Download
# ========
APKG_TAR_FILE=/tmp/prometheus-node-exporter.tar.xz
# The build of the processor of the NAS
case "$(uname -m)" in
  x86_64)  APKG_ARCH=amd64 ;;
  aarch64) APKG_ARCH=arm64 ;;
  armv7l)  APKG_ARCH=armv7 ;;
  *)
    logger "[${WHAT}] Error: unsupported processor: $(uname -m)"
    exit 1
    ;;
esac
URL="https://github.com/prometheus/node_exporter/releases/download/v${APKG_PKG_SHORT_VER}/node_exporter-${APKG_PKG_SHORT_VER}.linux-${APKG_ARCH}.tar.gz"
wget --progress none -O ${APKG_TAR_FILE} "${URL}" || exit 1

# Replace application by new application: only the program and its license
APKG_TAR_DIR=/tmp/prometheus-node-exporter.install
rm -rf ${APKG_TAR_DIR}
mkdir -p ${APKG_TAR_DIR}
tar --strip-components=1 -xf ${APKG_TAR_FILE} -C ${APKG_TAR_DIR}/ || exit 1
cp -f ${APKG_TAR_DIR}/node_exporter "${APKG_PKG_DIR}"/prometheus-node-exporter || exit 1
for as_file in LICENSE NOTICE; do
  cp -f ${APKG_TAR_DIR}/${as_file} "${APKG_PKG_DIR}"/ || exit 1
done
rm -rf ${APKG_TAR_DIR} ${APKG_TAR_FILE}


logger "[${WHAT}] Application installed."

# ------------------------------------------------------------------------------
exit 0
