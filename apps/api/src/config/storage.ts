import { createHash, createHmac } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "./env.js";

const useS3 = Boolean(
  env.S3_ENDPOINT && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
);

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function buildS3SignedHeaders(
  method: "GET" | "PUT" | "DELETE",
  key: string,
  payloadHash: string,
  contentType?: string
) {
  const endpoint = new URL(env.S3_ENDPOINT);
  const encodedKey = key
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const canonicalUri = `/${env.S3_BUCKET}/${encodedKey}`;
  const url = `${endpoint.origin}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const headers: Record<string, string> = {
    host: endpoint.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    headers["content-type"] = contentType;
  }

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys
    .map((k) => `${k}:${headers[k]}\n`)
    .join("");
  const signedHeaders = sortedKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${env.S3_REGION}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${env.S3_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmacSha256(kDate, env.S3_REGION);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  headers.authorization = `AWS4-HMAC-SHA256 Credential=${env.S3_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return { url, headers };
}

export async function putObject(
  key: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  if (useS3) {
    const { url, headers } = buildS3SignedHeaders(
      "PUT",
      key,
      sha256Hex(body),
      contentType
    );
    const res = await fetch(url, {
      method: "PUT",
      headers,
      body: new Uint8Array(body),
    });
    if (!res.ok) {
      throw new Error(`S3 upload failed (${res.status})`);
    }
    return;
  }

  const targetPath = path.resolve(env.LOCAL_STORAGE_DIR, key);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, body);
}

export async function getObjectBuffer(key: string): Promise<Buffer> {
  if (useS3) {
    const { url, headers } = buildS3SignedHeaders(
      "GET",
      key,
      sha256Hex("")
    );
    const res = await fetch(url, { method: "GET", headers });
    if (!res.ok) {
      throw new Error(`S3 download failed (${res.status})`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  const targetPath = path.resolve(env.LOCAL_STORAGE_DIR, key);
  return fs.readFile(targetPath);
}

export async function deleteObject(key: string): Promise<void> {
  if (useS3) {
    const { url, headers } = buildS3SignedHeaders(
      "DELETE",
      key,
      sha256Hex("")
    );
    await fetch(url, { method: "DELETE", headers });
    return;
  }
  const targetPath = path.resolve(env.LOCAL_STORAGE_DIR, key);
  await fs.rm(targetPath, { force: true });
}

export function getStorageMode(): "s3" | "local" {
  return useS3 ? "s3" : "local";
}
