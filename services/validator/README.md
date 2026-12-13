# E-invoice validation sidecar

Small Java service that checks e-invoices with the
[KoSIT validator](https://github.com/itplr-kosit/validator) (XRechnung
configuration) and [Mustang](https://www.mustangproject.org/) (ZUGFeRD /
Factur-X, EN 16931, PDF/A-3). Rechly calls it for the public validator page
(`/tools/e-rechnung-validator`) and for the e-invoice inbox.

It uses the same pinned versions as `docs/COMPLIANCE_VALIDATION.md`:
KoSIT 1.6.3, XRechnung configuration 2026-08-31 and Mustang 2.26.0. The
Docker build verifies each download against its SHA-256.

## Endpoints

| Method | Path | Body | Answer |
|---|---|---|---|
| `POST` | `/mustang` | XML or PDF bytes | Mustang report (XML) |
| `POST` | `/kosit` | XML bytes | KoSIT report (XML); header `X-Kosit-Status` is 200, 406 or 422 |
| `GET` | `/health` | – | `ok` |

Files are validated from memory. The service writes no files, and with the
included `logback.xml` it logs errors only (no validation messages, no file
checksums). Bodies above `MAX_BYTES` (default 10 MB) get `413`.

## Run with Docker

```bash
docker compose -f deploy/validator/docker-compose.yml up -d --build
```

Then set this in the environment of the Rechly web app and restart it:

```bash
EINVOICE_VALIDATOR_URL=http://rechly-validator:8080
```

The web app must be able to reach the container under that name. The compose
file puts the validator on its own network `rechly-validator`; attach the web
container to it as well.

### Web app started by Coolify or a similar platform

Such a platform creates a new web container on every deploy, on a network of
its own (Coolify: `coolify`), so attaching the web container by hand does not
last. Let the validator join that network instead:

```bash
docker compose -f deploy/validator/docker-compose.yml -f deploy/validator/docker-compose.shared-network.yml up -d --build
```

For a network with another name, put `RECHLY_APP_NETWORK=<name>` in front of
the command. Check from inside the web container:

```bash
docker exec <web-container> node -e "fetch('http://rechly-validator:8080/health').then(r=>r.text()).then(console.log,console.error)"
```

It must print `ok`. Trade-off of this setup: through the second network the
validator has a route to the internet, and the other containers on that
network can call it.

The service needs about 900 MB of memory while running (limit in the compose
file: 1800 MB). On a server with little free memory, start it with smaller
limits. Measured with these values: about 400 MB idle and 700 MB after the
live tests, with a hard limit of 1100 MB:

```bash
RECHLY_VALIDATOR_MEMORY=1100m RECHLY_VALIDATOR_KOSIT_HEAP=320m RECHLY_VALIDATOR_SIDECAR_HEAP=448m RECHLY_VALIDATOR_WORKERS=1 docker compose -f deploy/validator/docker-compose.yml -f deploy/validator/docker-compose.shared-network.yml up -d --build
```

The compose file gives the container a read-only file system, a RAM-backed
`/tmp`, a memory limit and a network without internet access. Keep it that
way: uploaded files come from strangers.

Without `EINVOICE_VALIDATOR_URL` the validator page answers "Prüfdienst
nicht eingerichtet", and the inbox stores files with the status "nicht
geprüft".

## Run without Docker (development)

Java 21 is required. Download the three artifacts listed in
`docs/COMPLIANCE_VALIDATION.md`, unzip the configuration, then:

```bash
java -jar validator-1.6.3-standalone.jar -s config/scenarios.xml -r config -D -H 127.0.0.1 -P 8081 -G
```

```bash
PORT=8082 java -Dlogback.configurationFile=services/validator/logback.xml -cp Mustang-CLI-2.26.0.jar services/validator/ValidatorSidecar.java
```

```bash
EINVOICE_VALIDATOR_URL=http://127.0.0.1:8082 npm run dev
```

With the sidecar running, `EINVOICE_VALIDATOR_URL=http://127.0.0.1:8082 npx tsx --test tests/einvoice-validator-live.test.ts`
runs the live checks; without the variable they are skipped.
