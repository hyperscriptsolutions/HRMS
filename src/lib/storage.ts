import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { Readable } from "stream";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { connectDB } from "./db";
import { AppError } from "./errors";
import { safeFileName } from "./utils";

export type StorageProvider = "cloudinary" | "gridfs" | "local" | "s3";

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
const GRIDFS_BUCKET_NAME = "private_files";

function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function configureCloudinary() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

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

async function getGridFSBucket() {
  await connectDB();
  const db = mongoose.connection.db;
  if (!db) {
    throw new AppError("Database connection is not ready.", 500, "DB_NOT_READY");
  }
  return new mongoose.mongo.GridFSBucket(db, { bucketName: GRIDFS_BUCKET_NAME });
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

/**
 * Storage key encoding for Cloudinary:
 *   `${resourceType}::${format}::${publicId}`
 * Non-image files use resource_type="raw" so PDFs/DOCX/TXT always stream exact original bytes.
 */
function encodeCloudinaryKey(resourceType: "image" | "raw", format: string, publicId: string) {
  return `${resourceType}::${format}::${publicId}`;
}

function decodeCloudinaryKey(storageKey: string): {
  resourceType: "image" | "raw";
  format: string;
  publicId: string;
} {
  const parts = storageKey.split("::");
  if (parts.length === 3) {
    return {
      resourceType: parts[0] === "image" ? "image" : "raw",
      format: parts[1],
      publicId: parts[2],
    };
  }
  return { resourceType: "raw", format: "", publicId: storageKey };
}

/**
 * Saves a private file permanently:
 * - Uses Cloudinary (type: "authenticated") when CLOUDINARY_* env vars are configured.
 * - Falls back to MongoDB GridFS otherwise.
 */
export async function savePrivateFile(
  buffer: Buffer,
  employeeCode: string,
  originalName: string,
  mimeType = "application/octet-stream"
): Promise<{ storageKey: string; provider: StorageProvider }> {
  const safeCode = safeFileName(employeeCode);
  const cleanedName = safeFileName(originalName);
  const uniquePrefix = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;

  if (isCloudinaryConfigured()) {
    configureCloudinary();
    const isImage = mimeType.startsWith("image/");
    const resourceType: "image" | "raw" = isImage ? "image" : "raw";
    const ext = path.extname(cleanedName).replace(".", "").toLowerCase();
    const baseName = path.basename(cleanedName, path.extname(cleanedName));
    const folder = `hyperscript-hrms/${safeCode}`;
    const publicId = isImage ? `${uniquePrefix}-${baseName}` : `${uniquePrefix}-${cleanedName}`;

    const uploaded = await new Promise<{ public_id: string; format?: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          public_id: publicId,
          resource_type: resourceType,
          type: "authenticated",
          overwrite: false,
        },
        (err, res) => {
          if (err || !res) return reject(err || new Error("Cloudinary upload failed."));
          resolve({ public_id: res.public_id, format: res.format });
        }
      );
      Readable.from(buffer).pipe(stream);
    });

    const format = isImage ? uploaded.format || ext || "jpg" : "";
    return {
      storageKey: encodeCloudinaryKey(resourceType, format, uploaded.public_id),
      provider: "cloudinary",
    };
  }

  // Fallback: MongoDB GridFS
  const storageKey = `${safeCode}/${uniquePrefix}-${cleanedName}`;
  const bucket = await getGridFSBucket();
  await new Promise<void>((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(storageKey, {
      metadata: { contentType: mimeType, employeeCode: safeCode, originalName },
    });
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve());
    Readable.from(buffer).pipe(uploadStream);
  });

  return { storageKey, provider: "gridfs" };
}

export async function readPrivateFile(
  storageKey: string,
  provider?: StorageProvider
): Promise<Buffer> {
  // 1. Cloudinary private/authenticated fetch (server-side proxy — hides keys & preserves RBAC)
  if (provider === "cloudinary" || (!provider && storageKey.includes("::"))) {
    if (!isCloudinaryConfigured()) {
      throw new AppError(
        "Cloudinary environment variables are not configured on this server.",
        500,
        "STORAGE_NOT_CONFIGURED"
      );
    }
    configureCloudinary();
    const { resourceType, format, publicId } = decodeCloudinaryKey(storageKey);
    const expiresAt = Math.floor(Date.now() / 1000) + 120;

    // Generate short-lived signed API download URL for authenticated asset
    const signedUrl = cloudinary.utils.private_download_url(publicId, format, {
      resource_type: resourceType,
      type: "authenticated",
      expires_at: expiresAt,
    });

    const res = await fetch(signedUrl, { cache: "no-store" });
    if (!res.ok) {
      throw new AppError(
        `Could not retrieve document from Cloudinary (${res.status}).`,
        404,
        "FILE_NOT_FOUND"
      );
    }
    const arrayBuf = await res.arrayBuffer();
    return Buffer.from(arrayBuf);
  }

  // 2. MongoDB GridFS
  if (!provider || provider === "gridfs") {
    try {
      const bucket = await getGridFSBucket();
      const files = await bucket.find({ filename: storageKey }).limit(1).toArray();
      if (files.length > 0) {
        const chunks: Buffer[] = [];
        await new Promise<void>((resolve, reject) => {
          const downloadStream = bucket.openDownloadStream(files[0]._id);
          downloadStream.on("data", (chunk: Buffer) => chunks.push(chunk));
          downloadStream.on("error", reject);
          downloadStream.on("end", () => resolve());
        });
        return Buffer.concat(chunks);
      }
      if (provider === "gridfs") {
        throw new AppError("Document file could not be found in GridFS.", 404, "FILE_NOT_FOUND");
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
    }
  }

  // 3. Legacy local disk fallback
  const dir = getStorageDir();
  const fullPath = path.resolve(dir, storageKey);
  if (!fullPath.startsWith(path.resolve(dir))) {
    throw new AppError("Invalid storage path.", 403, "FORBIDDEN");
  }

  try {
    return await fs.readFile(fullPath);
  } catch {
    throw new AppError(
      "Document file is no longer on the server (uploaded before cloud storage was enabled). Please re-upload it from Admin → Documents.",
      404,
      "FILE_NOT_FOUND"
    );
  }
}

export async function deletePrivateFile(
  storageKey: string,
  provider?: StorageProvider
): Promise<void> {
  if (provider === "cloudinary" || storageKey.includes("::")) {
    if (!isCloudinaryConfigured()) return;
    configureCloudinary();
    const { resourceType, publicId } = decodeCloudinaryKey(storageKey);
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
        type: "authenticated",
      });
    } catch {
      // Ignore cleanup errors
    }
    return;
  }

  if (!provider || provider === "gridfs") {
    try {
      const bucket = await getGridFSBucket();
      const files = await bucket.find({ filename: storageKey }).toArray();
      for (const f of files) {
        await bucket.delete(f._id);
      }
      if (provider === "gridfs") return;
    } catch {
      // Ignore cleanup errors
    }
  }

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
