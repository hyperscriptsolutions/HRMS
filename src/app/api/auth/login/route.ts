import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User, type IUser } from "@/models/User";
import { Employee } from "@/models/Employee";
import { loginSchema } from "@/lib/validators";
import { createSession, setSessionCookie, verifyPassword } from "@/lib/auth";
import { AppError, fail, ok } from "@/lib/errors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`login:${ip}`, 15, 15 * 60 * 1000);
    if (!limit.allowed) {
      throw new AppError("Too many login attempts. Please wait 15 minutes.", 429, "RATE_LIMITED");
    }

    const body = await req.json();
    const parsed = loginSchema.parse(body);
    const rawIdentifier = (parsed.identifier || parsed.email || "").trim();
    const lowerIdentifier = rawIdentifier.toLowerCase();
    const upperIdentifier = rawIdentifier.toUpperCase();

    await connectDB();

    // Look up by email, username/Admin ID, or linked Employee ID (e.g. HS-0001)
    let user: (IUser & { _id: unknown }) | null = (await User.findOne({
      $or: [{ email: lowerIdentifier }, { username: lowerIdentifier }],
    }).select("+passwordHash")) as (IUser & { _id: unknown }) | null;

    if (!user) {
      const emp = await Employee.findOne({ employeeCode: upperIdentifier })
        .select("_id user")
        .lean();
      if (emp) {
        user = (
          emp.user
            ? await User.findById(emp.user).select("+passwordHash")
            : await User.findOne({ employee: emp._id }).select("+passwordHash")
        ) as (IUser & { _id: unknown }) | null;
      }
    }

    if (!user || !user.isActive) {
      await recordAudit({
        actorEmail: lowerIdentifier,
        actorRole: "anonymous",
        action: "AUTH_LOGIN_FAILED",
        entityType: "user",
        summary: `Failed login attempt for ${rawIdentifier}`,
        req,
      });
      throw new AppError("Invalid ID/email or password.", 401, "INVALID_CREDENTIALS");
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      await recordAudit({
        actorEmail: user.email,
        actorRole: user.role,
        action: "AUTH_LOGIN_FAILED",
        entityType: "user",
        entityId: String(user._id),
        summary: `Invalid password attempt for ${rawIdentifier}`,
        req,
      });
      throw new AppError("Invalid ID/email or password.", 401, "INVALID_CREDENTIALS");
    }

    user.lastLoginAt = new Date();
    await user.save();

    const rememberMe = Boolean(parsed.rememberMe);
    const { rawToken, expiresAt } = await createSession(String(user._id), req, { rememberMe });
    await setSessionCookie(rawToken, expiresAt, { rememberMe });

    let employeeCode: string | null = null;
    if (user.employee) {
      const emp = await Employee.findById(user.employee).select("employeeCode").lean();
      employeeCode = emp?.employeeCode ?? null;
    }

    await recordAudit({
      actorEmail: user.email,
      actorRole: user.role,
      action: "AUTH_LOGIN_SUCCESS",
      entityType: "user",
      entityId: String(user._id),
      summary: `${user.fullName} signed in${rememberMe ? " (remembered 7 days)" : ""}`,
      req,
    });

    return ok({
      user: {
        id: String(user._id),
        email: user.email,
        username: user.username ?? null,
        fullName: user.fullName,
        role: user.role,
        employeeId: user.employee ? String(user.employee) : null,
        employeeCode,
      },
      rememberMe,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    return fail(err);
  }
}
