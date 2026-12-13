#!/bin/sh
# Starts the KoSIT daemon on localhost and the sidecar HTTP server in front.
set -eu
cd /opt/validator

java -Xmx512m -jar kosit.jar \
    -s kosit-config/scenarios.xml -r kosit-config \
    -D -H 127.0.0.1 -P "${KOSIT_PORT:-8081}" -G &

export KOSIT_URL="http://127.0.0.1:${KOSIT_PORT:-8081}/"
exec java -Xmx768m \
    -Dlogback.configurationFile=/opt/validator/logback.xml \
    -Djava.io.tmpdir=/tmp \
    -cp mustang.jar:classes ValidatorSidecar
