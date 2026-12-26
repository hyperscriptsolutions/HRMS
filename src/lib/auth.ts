import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { connectDB } from "./db";
import { Session } from "@/models/Session";
import { User, type UserRole } from "@/models/User";
import { Employee } from "@/models/Employee";
import { AppError } from "./errors";

export const SESSION_COOKIE_NAME = "hs_hrms_session";
const REMEMBER_ME_TTL_DAYS = 7;
const DEFAULT_SESSION_TTL_HOURS = 24;

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  employeeId: string | null;
  employeeCode: string | null;
  department: string | null;
  designation: string | null;
  permissions: string[];
  mustChangePassword: boolean;
}

export function hashSessionToken(rawToken: string): string {
  const secret = process.env.SESSION_SECRET || "dev-session-secret";
  return crypto.createHmac("sha256", secret).update(rawToken).digest("hex");
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function createSession(
  userId: string,
  req?: NextRequest | Request,
  options?: { rememberMe?: boolean }
) {
  await connectDB();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const rememberMe = Boolean(options?.rememberMe);
  const ttlMs = rememberMe
    ? REMEMBER_ME_TTL_DAYS * 24 * 60 * 60 * 1000
    : DEFAULT_SESSION_TTL_HOURS * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  const userAgent = req?.headers.get("user-agent")?.slice(0, 300) ?? "";
  const ipAddress =
    req?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req?.headers.get("x-real-ip") ||
    "127.0.0.1";

  await Session.create({
    tokenHash,
    user: userId,
    expiresAt,
    userAgent,
    ipAddress,
  });

  return { rawToken, expiresAt, rememberMe };
}

export async function setSessionCookie(
  rawToken: string,
  expiresAt: Date,
  options?: { rememberMe?: boolean }
) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // Persistent 7-day cookie only when "Remember me for 7 days" is checked; otherwise browser session cookie
    ...(options?.rememberMe ? { expires: expiresAt } : {}),
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0),
  });
}

export async function destroySession(rawToken?: string | null) {
  if (!rawToken) return;
  await connectDB();
  const tokenHash = hashSessionToken(rawToken);
  await Session.deleteOne({ tokenHash });
}

export async function getSessionTokenFromRequest(req?: NextRequest | Request): Promise<string | null> {
  if (req && "cookies" in req && typeof req.cookies?.get === "function") {
    return req.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  }
  const cookieHeader = req?.headers.get("cookie");
  if (cookieHeader) {
    const parts = cookieHeader.split(";");
    for (const part of parts) {
      const [k, ...v] = part.trim().split("=");
      if (k === SESSION_COOKIE_NAME) return decodeURIComponent(v.join("="));
    }
  }
  try {
    const cookieStore = await cookies();
    return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  } catch {
    return null;
  }
}

export async function getCurrentUser(req?: NextRequest | Request): Promise<SessionUser | null> {
  const rawToken = await getSessionTokenFromRequest(req);
  if (!rawToken) return null;

  await connectDB();
  const tokenHash = hashSessionToken(rawToken);
  const session = await Session.findOne({
    tokenHash,
    expiresAt: { $gt: new Date() },
  }).lean();

  if (!session) return null;

  const user = await User.findById(session.user).lean();
  if (!user || !user.isActive) return null;

  let employeeCode: string | null = null;
  let department: string | null = null;
  let designation: string | null = null;
  const employeeId = user.employee ? String(user.employee) : null;

  if (employeeId) {
    const emp = await Employee.findById(employeeId)
      .select("employeeCode department designation status isActive")
      .lean();
    if (emp) {
      employeeCode = emp.employeeCode;
      department = emp.department;
      designation = emp.designation;
    }
  }

  return {
    id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    employeeId,
    employeeCode,
    department,
    designation,
    permissions: user.permissions ?? [],
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

export async function requireAuth(req?: NextRequest | Request): Promise<SessionUser> {
  const user = await getCurrentUser(req);
  if (!user) {
    throw new AppError("Authentication required. Please sign in.", 401, "UNAUTHORIZED");
  }
  return user;
}

export async function requireRole(
  roles: UserRole[],
  req?: NextRequest | Request
): Promise<SessionUser> {
  const user = await requireAuth(req);
  if (!roles.includes(user.role)) {
    throw new AppError("You do not have permission to perform this action.", 403, "FORBIDDEN");
  }
  return user;
}

export async function requireAdmin(req?: NextRequest | Request): Promise<SessionUser> {
  return requireRole(["super_admin"], req);
}

export function assertSelfOrAdmin(user: SessionUser, targetEmployeeId: string) {
  if (user.role === "super_admin") return;
  if (!user.employeeId || String(user.employeeId) !== String(targetEmployeeId)) {
    throw new AppError("You are not authorized to access this employee record.", 403, "FORBIDDEN");
  }
}

export function verifyIntegrationApiKey(req: NextRequest | Request): boolean {
  const expected = process.env.INTEGRATION_API_KEY;
  if (!expected) return false;
  const provided = req.headers.get("x-api-key") || "";
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
