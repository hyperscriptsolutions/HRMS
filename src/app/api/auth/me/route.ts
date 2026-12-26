import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    return ok({ user });
  } catch (err) {
    return fail(err);
  }
}
