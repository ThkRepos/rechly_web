import {
    constants, createCipheriv, createHash, createPrivateKey, createPublicKey, generateKeyPairSync,
    publicEncrypt, randomBytes, sign, type JsonWebKey,
} from "node:crypto";

/**
 * Wire format between Rechly and the GTB queue service.
 *
 * Every request is a compact JWS (RFC 7515), signed with the key that is registered with the
 * company's GTB seal. The invoice inside an order is a compact JWE (RFC 7516), encrypted with the
 * public key of GTB, so nothing between here and the signature step in GTB can read it.
 */

export const SEAL_ID = /^GS(-[0-9A-HJKMNP-TV-Z]{5}){4}$/;
/** What GTB takes at most. */
export const PDF_MAX_BYTES = 2 * 1024 * 1024;
export const INVOICE_NUMBER = /^[A-Za-z0-9-]{1,32}$/;

const encode = (value: Buffer | string) => Buffer.from(value).toString("base64url");
const json = (value: unknown) => encode(JSON.stringify(value));

export const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("base64url");

/** A key pair on P-256. Only the public part leaves this instance, for the registration of the seal. */
export function createSealKey(): { privateKey: string; publicKey: string } {
    const pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
    return {
        privateKey: pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
        publicKey: pair.publicKey.export({ type: "spki", format: "pem" }).toString(),
    };
}

export const publicKeyOf = (privateKey: string) =>
    createPublicKey(createPrivateKey(privateKey)).export({ type: "spki", format: "pem" }).toString();

/** What the seal register asks a new key to sign. */
const KEY_CHALLENGE = /^gtb-siegel-shop-key-v1:(GS(?:-[0-9A-HJKMNP-TV-Z]{5}){4}):[A-Za-z0-9_-]{16,64}$/;

/** Signs nothing but a challenge of the register, so the key cannot be used for a foreign text. */
export function proveKey(privateKey: string, challenge: string): { sealId: string; proof: string } | null {
    const match = KEY_CHALLENGE.exec(challenge);
    return match && {
        sealId: match[1],
        proof: sign("sha256", Buffer.from(challenge), createPrivateKey(privateKey)).toString("base64"),
    };
}

export function signRequest(
    access: { sealId: string; privateKey: string },
    origin: string,
    operation: string,
    claims: Record<string, unknown>,
    now = Math.floor(Date.now() / 1000),
    type = "gtb-delivery+jws",
): string {
    const input = [
        json({ alg: "ES256", typ: type, kid: access.sealId }),
        json({
            ...claims, iss: access.sealId, aud: origin, op: operation, iat: now, exp: now + 60,
            jti: randomBytes(16).toString("base64url"),
        }),
    ].join(".");
    const signature = sign("sha256", Buffer.from(input), { key: createPrivateKey(access.privateKey), dsaEncoding: "ieee-p1363" });
    return `${input}.${encode(signature)}`;
}

/** A company by its contact UUID, or the person behind a purchase by the request ID of the GTB checkout. */
export type GtbTarget = { contact: string } | { purchase: string };

/** The header is authenticated and names sender, order and target, so the content fits no other order. */
export function sealInvoice(
    key: JsonWebKey & { kid?: string },
    binding: { sealId: string; orderId: string; target: GtbTarget },
    invoice: { number: string; pdf: Buffer },
): string {
    if (key.kty !== "RSA" || !key.kid || key.alg !== "RSA-OAEP-256") throw new Error("Unexpected GTB transport key");
    const header = json({
        alg: "RSA-OAEP-256", enc: "A256GCM", typ: "gtb-order+jwe", kid: key.kid,
        iss: binding.sealId, order: binding.orderId, ...binding.target,
    });
    const secret = randomBytes(32);
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", secret, iv);
    cipher.setAAD(Buffer.from(header, "ascii"));
    const content = Buffer.concat([
        cipher.update(JSON.stringify({ number: invoice.number, pdf: invoice.pdf.toString("base64") }), "utf8"),
        cipher.final(),
    ]);
    const wrapped = publicEncrypt({
        key: createPublicKey({ key, format: "jwk" }), padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256",
    }, secret);
    return [header, encode(wrapped), encode(iv), encode(content), encode(cipher.getAuthTag())].join(".");
}
