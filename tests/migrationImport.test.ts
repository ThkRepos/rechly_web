import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import {
    autoDetectColumnMapping,
    decodeFileBuffer,
    mapRowsToClientsWithIssues,
    normalizeClientType,
    parseCsvTextToRows,
    toAppwriteClientDocument,
    validateAndNormalizeMigrationClient,
} from "../src/lib/migration/importer";
import {
    handleMigrationImportRequest,
    type MigrationImportDeps,
    type MigrationImportResult,
} from "../src/lib/server/migrationImport";

interface AppwriteColumn {
    key: string;
    type: string;
    required: boolean;
    size?: number;
    format?: string;
    elements?: string[];
}

const appwriteConfig = JSON.parse(readFileSync("appwrite.config.json", "utf8")) as {
    tables: Array<{ $id: string; columns: AppwriteColumn[] }>;
};
const clientsColumns = appwriteConfig.tables.find((t) => t.$id === "clients")!.columns;

function validateAgainstAppwriteClientsSchema(data: Record<string, unknown>) {
    for (const [key, value] of Object.entries(data)) {
        const col = clientsColumns.find((c) => c.key === key);
        if (!col) {
            throw Object.assign(
                new Error(`Invalid document structure: Unknown attribute: "${key}"`),
                { code: 400 },
            );
        }
        if (value === null || value === undefined) {
            if (col.required) {
                throw Object.assign(
                    new Error(`Invalid document structure: Missing required attribute "${key}"`),
                    { code: 400 },
                );
            }
            continue;
        }
        if (col.type === "string" || col.type === "datetime") {
            if (typeof value !== "string") {
                throw Object.assign(
                    new Error(`Invalid document structure: Attribute "${key}" must be a string`),
                    { code: 400 },
                );
            }
            if (col.size && value.length > col.size) {
                throw Object.assign(
                    new Error(`Invalid document structure: Attribute "${key}" exceeds size ${col.size}`),
                    { code: 400 },
                );
            }
            if (col.format === "enum" && col.elements && !col.elements.includes(value)) {
                throw Object.assign(
                    new Error(
                        `Invalid document structure: Attribute "${key}" must be one of: ${col.elements.join(", ")}`,
                    ),
                    { code: 400 },
                );
            }
            if (col.type === "datetime" && Number.isNaN(Date.parse(value))) {
                throw Object.assign(
                    new Error(`Invalid document structure: Attribute "${key}" must be a valid ISO datetime`),
                    { code: 400 },
                );
            }
        }
    }

    for (const col of clientsColumns) {
        if (col.required && (data[col.key] === undefined || data[col.key] === null || data[col.key] === "")) {
            throw Object.assign(
                new Error(`Invalid document structure: Missing required attribute "${col.key}"`),
                { code: 400 },
            );
        }
    }
}

function createMockAppwrite(initialClients: Array<Record<string, unknown>> = []) {
    const storedClients: Array<Record<string, unknown>> = initialClients.map((doc, idx) => ({
        $id: `existing-${idx + 1}`,
        userId: "user-1",
        ...doc,
    }));
    let seq = 1;

    const databases = {
        async listDocuments(_dbId: string, collectionId: string) {
            if (collectionId === "clients") {
                return { documents: storedClients };
            }
            return { documents: [] };
        },
        async createDocument(
            _dbId: string,
            collectionId: string,
            documentId: string,
            data: Record<string, unknown>,
            permissions?: string[],
        ) {
            if (collectionId === "clients") {
                validateAgainstAppwriteClientsSchema(data);
                assert.ok(
                    Array.isArray(permissions) && permissions.some((p) => p.includes("user:user-1")),
                    "Client document must carry owner permissions",
                );
                const doc = {
                    $id: documentId === "unique()" ? `cli-${seq++}` : documentId,
                    ...data,
                };
                storedClients.push(doc);
                return doc;
            }
            return { $id: `doc-${seq++}`, ...data };
        },
    };

    const deps: MigrationImportDeps = {
        createSessionClient: async () => ({
            account: {
                get: async () => ({ $id: "user-1", email: "user@example.invalid" }),
            },
        }),
        createAdminClient: async () => ({
            databases: databases as unknown as Awaited<
                ReturnType<MigrationImportDeps["createAdminClient"]>
            >["databases"],
        }),
    };

    return { deps, storedClients };
}

async function postImport(
    deps: MigrationImportDeps,
    payload: Record<string, unknown>,
): Promise<MigrationImportResult> {
    const req = new NextRequest("http://localhost/api/migration/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    const res = await handleMigrationImportRequest(req, deps);
    assert.equal(res.status, 200);
    return (await res.json()) as MigrationImportResult;
}

describe("CSV Client Migration Mapping & Route Handler", () => {
    it("maps and validates minimal client CSV across delimiters, BOM, and Windows/Mac line endings", () => {
        const variants: Array<{ label: string; bytes: Uint8Array }> = [
            {
                label: "semicolon + LF",
                bytes: new TextEncoder().encode(
                    "Name;Straße;PLZ;Ort\nBeispiel Bau GmbH;Musterweg 10;12345;Musterstadt",
                ),
            },
            {
                label: "semicolon + UTF-8 BOM + CRLF",
                bytes: new Uint8Array([
                    0xef,
                    0xbb,
                    0xbf,
                    ...new TextEncoder().encode(
                        "Name;Straße;PLZ;Ort\r\nBeispiel Bau GmbH;Musterweg 10;12345;Musterstadt\r\n",
                    ),
                ]),
            },
            {
                label: "semicolon + Mac CR + Name/Firma header",
                bytes: new TextEncoder().encode(
                    "Name/Firma;Straße;PLZ;Ort\rBeispiel Bau GmbH;Musterweg 10;12345;Musterstadt\r",
                ),
            },
            {
                label: "comma + LF",
                bytes: new TextEncoder().encode(
                    "Name,Straße,PLZ,Ort\nBeispiel Bau GmbH,Musterweg 10,12345,Musterstadt",
                ),
            },
        ];

        for (const { label, bytes } of variants) {
            const text = decodeFileBuffer(bytes);
            const parsed = parseCsvTextToRows(text);
            assert.equal(parsed.detectedEntityType, "clients", label);
            const mapping = autoDetectColumnMapping(parsed.headers, "clients");
            const { clients, invalidRows } = mapRowsToClientsWithIssues(parsed.rows, mapping);

            assert.equal(invalidRows.length, 0, label);
            assert.equal(clients.length, 1, label);
            assert.equal(clients[0].name, "Beispiel Bau GmbH", label);
            assert.equal(clients[0].address_line1, "Musterweg 10", label);
            assert.equal(clients[0].postal_code, "12345", label);
            assert.equal(clients[0].city, "Musterstadt", label);
            assert.equal(clients[0].country, "Deutschland", label);
            assert.equal(clients[0].client_type, "company", label);

            // Document produced for Appwrite must satisfy appwrite.config.json schema
            const doc = toAppwriteClientDocument(clients[0], "user-1");
            assert.doesNotThrow(() => validateAgainstAppwriteClientsSchema(doc), label);
        }
    });

    it("normalizes legacy client_type values and requires only name", () => {
        assert.equal(normalizeClientType("b2b"), "company");
        assert.equal(normalizeClientType("b2g"), "company");
        assert.equal(normalizeClientType("person"), "person");
        assert.equal(normalizeClientType(undefined), "company");

        const minimal = validateAndNormalizeMigrationClient({ name: "Nur Name GmbH" }, 2);
        assert.equal(minimal.valid, true);
        if (minimal.valid) {
            assert.equal(minimal.client.name, "Nur Name GmbH");
            assert.equal(minimal.client.country, "Deutschland");
            assert.equal(minimal.client.address_line1, "—");
            assert.equal(minimal.client.postal_code, "00000");
            assert.equal(minimal.client.city, "Unbekannt");
            assert.equal(minimal.client.email, undefined);
        }

        const missingName = validateAndNormalizeMigrationClient({ address_line1: "Hauptstr. 1" }, 3);
        assert.equal(missingName.valid, false);
        if (!missingName.valid) {
            assert.match(missingName.reason, /Zeile 3/);
        }
    });

    it("imports minimal client via route handler with skipDuplicates on and off against Appwrite schema", async () => {
        const csvBytes = new Uint8Array([
            0xef,
            0xbb,
            0xbf,
            ...new TextEncoder().encode(
                "Name;Straße;PLZ;Ort\r\nBeispiel Bau GmbH;Musterweg 10;12345;Musterstadt\r\n",
            ),
        ]);
        const parsed = parseCsvTextToRows(decodeFileBuffer(csvBytes));
        const mapping = autoDetectColumnMapping(parsed.headers, "clients");
        const { clients } = mapRowsToClientsWithIssues(parsed.rows, mapping);

        const mock = createMockAppwrite();

        // First import with skipDuplicates: true -> inserted = 1
        const first = await postImport(mock.deps, {
            skipDuplicates: true,
            clients,
        });
        assert.equal(first.clients.inserted, 1);
        assert.equal(first.clients.skipped, 0);
        assert.equal(first.clients.failed, 0);
        assert.deepEqual(first.errors, []);
        assert.equal(mock.storedClients.length, 1);
        assert.equal(mock.storedClients[0].status, "active");
        assert.ok(typeof mock.storedClients[0].registrationDate === "string");
        assert.equal(mock.storedClients[0].clientType, "company");

        // Second import with skipDuplicates: true -> skipped = 1
        const secondSkipped = await postImport(mock.deps, {
            skipDuplicates: true,
            clients,
        });
        assert.equal(secondSkipped.clients.inserted, 0);
        assert.equal(secondSkipped.clients.skipped, 1);
        assert.equal(secondSkipped.clients.failed, 0);

        // Third import with skipDuplicates: false -> no rows skipped, inserted = 1
        const thirdAllowed = await postImport(mock.deps, {
            skipDuplicates: false,
            clients,
        });
        assert.equal(thirdAllowed.clients.inserted, 1);
        assert.equal(thirdAllowed.clients.skipped, 0);
        assert.equal(thirdAllowed.clients.failed, 0);
        assert.equal(mock.storedClients.length, 2);
    });

    it("imports 2 valid rows and reports 1 failed with clear reason when a 3-row CSV has 1 nameless row", async () => {
        const csv = [
            "Name;Straße;PLZ;Ort",
            "Beispiel Bau GmbH;Musterweg 10;12345;Musterstadt",
            ";Hauptstraße 5;67655;Kaiserslautern",
            "Muster Bau GmbH;;;",
        ].join("\r\n");

        const parsed = parseCsvTextToRows(csv);
        const mapping = autoDetectColumnMapping(parsed.headers, "clients");
        const { clients, invalidRows } = mapRowsToClientsWithIssues(parsed.rows, mapping);

        assert.equal(clients.length, 2);
        assert.equal(invalidRows.length, 1);
        assert.equal(invalidRows[0].rowNumber, 3);
        assert.match(invalidRows[0].reason, /Kundenname \/ Firma fehlt/);

        const mock = createMockAppwrite();
        const result = await postImport(mock.deps, {
            skipDuplicates: false,
            clients: [
                ...clients,
                ...invalidRows.map((r) => ({ name: "", row_number: r.rowNumber })),
            ],
        });

        assert.equal(result.clients.inserted, 2);
        assert.equal(result.clients.skipped, 0);
        assert.equal(result.clients.failed, 1);
        assert.equal(result.errors.length, 1);
        assert.match(result.errors[0], /Zeile 3.*Kundenname \/ Firma fehlt/);
        assert.equal(mock.storedClients.length, 2);
    });

    it("handles missing optional fields and legacy b2b client_type directly in POST payload", async () => {
        const mock = createMockAppwrite();
        const result = await postImport(mock.deps, {
            skipDuplicates: false,
            clients: [
                { name: "Minimal Kunde" },
                { name: "Legacy B2B GmbH", client_type: "b2b" as never },
                { name: "   " },
            ],
        });

        assert.equal(result.clients.inserted, 2);
        assert.equal(result.clients.skipped, 0);
        assert.equal(result.clients.failed, 1);
        assert.equal(result.errors.length, 1);
        assert.equal(mock.storedClients[0].country, "Deutschland");
        assert.equal(mock.storedClients[1].clientType, "company");
    });
});
