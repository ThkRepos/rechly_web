# Rechly e-invoice validation sidecar: KoSIT validator (daemon) + Mustang.
# Same pinned versions as docs/COMPLIANCE_VALIDATION.md; every download is
# verified against its SHA-256.
FROM eclipse-temurin:21-jdk AS build

ARG KOSIT_VERSION=1.6.3
ARG KOSIT_SHA256=799e64befca97d4080e03608c80b85dd5a5ecc5f4ae4f35d1116ec2855b9a7c9
ARG XRECHNUNG_CONFIG=xrechnung-3.0.2-validator-configuration-2026-08-31
ARG XRECHNUNG_CONFIG_RELEASE=v2026-08-31
ARG XRECHNUNG_CONFIG_SHA256=2530cd107c414511c5d0462ec10f886910395abfca820db82e83d70bf01221a8
ARG MUSTANG_VERSION=2.26.0
ARG MUSTANG_SHA256=42d7868cb68264874a7b8cab4c3587b03b23ccc7cd72373da917f66758bb9736

RUN set -eu; \
    apt-get update; apt-get install -y --no-install-recommends curl unzip; rm -rf /var/lib/apt/lists/*; \
    mkdir -p /opt/validator/kosit-config; cd /opt/validator; \
    curl -fsSL -o kosit.jar "https://github.com/itplr-kosit/validator/releases/download/v${KOSIT_VERSION}/validator-${KOSIT_VERSION}-standalone.jar"; \
    curl -fsSL -o config.zip "https://github.com/itplr-kosit/validator-configuration-xrechnung/releases/download/${XRECHNUNG_CONFIG_RELEASE}/${XRECHNUNG_CONFIG}.zip"; \
    curl -fsSL -o mustang.jar "https://repo.maven.apache.org/maven2/org/mustangproject/Mustang-CLI/${MUSTANG_VERSION}/Mustang-CLI-${MUSTANG_VERSION}.jar"; \
    echo "${KOSIT_SHA256}  kosit.jar" | sha256sum -c -; \
    echo "${XRECHNUNG_CONFIG_SHA256}  config.zip" | sha256sum -c -; \
    echo "${MUSTANG_SHA256}  mustang.jar" | sha256sum -c -; \
    unzip -q config.zip -d kosit-config; rm config.zip

WORKDIR /opt/validator
COPY ValidatorSidecar.java ./
RUN mkdir classes && javac -cp mustang.jar -d classes ValidatorSidecar.java && rm ValidatorSidecar.java

FROM eclipse-temurin:21-jre

COPY --from=build /opt/validator /opt/validator
WORKDIR /opt/validator
COPY logback.xml entrypoint.sh ./
RUN chmod 0555 entrypoint.sh && useradd --system --no-create-home validator
USER validator

ENV PORT=8080 KOSIT_PORT=8081 MAX_BYTES=10485760 WORKERS=2
EXPOSE 8080
# No curl in the image: ask /health through bash's TCP device.
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
    CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/${PORT:-8080} && printf 'GET /health HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q ok <&3"]
ENTRYPOINT ["/opt/validator/entrypoint.sh"]
