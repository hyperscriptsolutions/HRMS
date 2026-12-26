import { NextRequest } from "next/server";
import {
  clearSessionCookie,
  destroySession,
  getCurrentUser,
  getSessionTokenFromRequest,
} from "@/lib/auth";
import { fail, ok } from "@/lib/errors";
import { recordAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser(req);
    const token = await getSessionTokenFromRequest(req);
    await destroySession(token);
    await clearSessionCookie();

    if (user) {
      await recordAudit({
        actor: user,
        action: "AUTH_LOGOUT",
        entityType: "user",
        entityId: user.id,
        summary: `${user.fullName} signed out`,
        req,
      });
    }

    return ok({ loggedOut: true });
  } catch (err) {
    return fail(err);
  }
}
