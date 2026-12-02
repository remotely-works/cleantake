import { getSql } from "@/db/client.mjs";
import { applyStripeEvent, getStripe } from "@/lib/billing.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    const stripe = getStripe();
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    let event;
    if (stripe && secret) {
      const sig = request.headers.get("stripe-signature") || "";
      event = stripe.webhooks.constructEvent(raw, sig, secret);
    } else {
      event = JSON.parse(raw);
    }
    return jsonResponse(await applyStripeEvent(getSql(), event), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
