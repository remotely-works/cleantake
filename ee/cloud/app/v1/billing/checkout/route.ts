import { getSql } from "@/db/client.mjs";
import { publicOrigin, requireAuth } from "@/lib/auth.mjs";
import { createCheckoutSession } from "@/lib/billing.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "admin" });
    const body = await request.json().catch(() => ({}));
    const origin = publicOrigin(request);
    const session = await createCheckoutSession(getSql(), {
      orgId: ctx.org_id,
      seats: body.seats ?? 1,
      promoCode: body.promo_code || null,
      successUrl: body.success_url || `${origin}/${ctx.org_slug}/settings?billing=success`,
      cancelUrl: body.cancel_url || `${origin}/${ctx.org_slug}/settings?billing=canceled`,
    });
    return jsonResponse(session, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
