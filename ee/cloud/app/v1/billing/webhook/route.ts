import { getSql } from "@/db/client.mjs";
import { applyStripeEvent, getStripe } from "@/lib/billing.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    const stripe = getStripe();
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!stripe || !secret) return jsonResponse({ error: "Stripe webhook is not configured." }, 503);
    const sig = request.headers.get("stripe-signature") || "";
    const event = stripe.webhooks.constructEvent(raw, sig, secret);
    return jsonResponse(await applyStripeEvent(getSql(), event), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
