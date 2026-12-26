import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { AppError } from "./errors";
import { safeFileName } from "./utils";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
]);

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function getStorageDir(): string {
  const configured = process.env.LOCAL_STORAGE_DIR || "./storage/private";
  return path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
}

function getSigningSecret(): string {
  return (
    process.env.DOCUMENT_SIGNING_SECRET ||
    process.env.SESSION_SECRET ||
    "dev-doc-signing-secret"
  );
}

export function validateUploadFile(file: File) {
  if (!file || file.size === 0) {
    throw new AppError("Uploaded file is empty.", 400, "EMPTY_FILE");
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new AppError("File exceeds maximum allowed size of 10 MB.", 400, "FILE_TOO_LARGE");
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new AppError(
      "Unsupported file type. Allowed: PDF, JPG, PNG, WEBP, DOC, DOCX, XLS, XLSX, TXT.",
      400,
      "UNSUPPORTED_FILE_TYPE"
    );
  }
}

export async function savePrivateFile(
  buffer: Buffer,
  employeeCode: string,
  originalName: string
): Promise<{ storageKey: string; provider: "local" | "s3" }> {
  const dir = getStorageDir();
  const safeCode = safeFileName(employeeCode);
  const uniqueName = `${Date.now()}-${crypto.randomBytes(12).toString("hex")}-${safeFileName(originalName)}`;
  const storageKey = `${safeCode}/${uniqueName}`;
  const fullPath = path.resolve(dir, storageKey);

  // Prevent path traversal
  if (!fullPath.startsWith(path.resolve(dir))) {
    throw new AppError("Invalid storage path.", 400, "INVALID_PATH");
  }

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);

  return { storageKey, provider: "local" };
}

export async function readPrivateFile(storageKey: string): Promise<Buffer> {
  const dir = getStorageDir();
  const fullPath = path.resolve(dir, storageKey);

  if (!fullPath.startsWith(path.resolve(dir))) {
    throw new AppError("Invalid storage path.", 403, "FORBIDDEN");
  }

  try {
    return await fs.readFile(fullPath);
  } catch {
    throw new AppError("Document file could not be found in private storage.", 404, "FILE_NOT_FOUND");
  }
}

export async function deletePrivateFile(storageKey: string): Promise<void> {
  const dir = getStorageDir();
  const fullPath = path.resolve(dir, storageKey);
  if (!fullPath.startsWith(path.resolve(dir))) return;
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing file on cleanup
  }
}

export interface SignedDownloadPayload {
  docId: string;
  userId: string;
  mode: "view" | "download";
  exp: number;
}

export function createSignedDownloadToken(
  docId: string,
  userId: string,
  ttlSeconds = 300,
  mode: "view" | "download" = "download"
): { token: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload: SignedDownloadPayload = { docId, userId, mode, exp };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return {
    token: `${encoded}.${signature}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySignedDownloadToken(token: string): SignedDownloadPayload {
  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new AppError("Invalid download token.", 403, "INVALID_TOKEN");
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError("Download token signature verification failed.", 403, "INVALID_TOKEN");
  }

  let payload: SignedDownloadPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    throw new AppError("Malformed download token.", 403, "INVALID_TOKEN");
  }

  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
    throw new AppError("Download link has expired. Please request a new signed link.", 403, "TOKEN_EXPIRED");
  }

  return payload;
}
