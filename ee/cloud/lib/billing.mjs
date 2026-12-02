import Stripe from "stripe";
import { newId } from "./auth.mjs";

export const SEAT_PRICE_CENTS = 2000; // $20/month

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY || process.env.STRIPE_API_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export async function recordUsage(sql, {
  orgId,
  userId = null,
  repositoryId = null,
  renderJobId = null,
  kind,
  units,
  unitType,
  estimatedCostCents = 0,
  metadata = {},
}) {
  const id = newId("use");
  const [row] = await sql`
    INSERT INTO usage_events (
      id, org_id, user_id, repository_id, render_job_id, kind, units, unit_type, estimated_cost_cents, metadata_json
    ) VALUES (
      ${id}, ${orgId}, ${userId}, ${repositoryId}, ${renderJobId}, ${kind}, ${Number(units) || 0},
      ${unitType}, ${Math.max(0, Math.round(estimatedCostCents))}, ${sql.json(metadata)}
    )
    RETURNING *
  `;
  return row;
}

export async function checkSpendCap(sql, orgId) {
  const [org] = await sql`
    SELECT id, slug, subscription_status, monthly_spend_cap_cents FROM orgs WHERE id = ${orgId} LIMIT 1
  `;
  if (!org) throw Object.assign(new Error("Organization not found."), { status: 404 });
  if (!["active", "trialing"].includes(org.subscription_status)) {
    throw Object.assign(new Error(`Organization subscription is ${org.subscription_status}; activate billing to continue.`), { status: 402 });
  }
  const [row] = await sql`
    SELECT COALESCE(SUM(estimated_cost_cents), 0)::int AS spent_cents
    FROM usage_events
    WHERE org_id = ${orgId}
      AND created_at >= date_trunc('month', NOW())
  `;
  const spent = Number(row?.spent_cents || 0);
  if (org.monthly_spend_cap_cents > 0 && spent >= org.monthly_spend_cap_cents) {
    throw Object.assign(
      new Error(`Monthly spend cap reached (${(spent / 100).toFixed(2)} / ${(org.monthly_spend_cap_cents / 100).toFixed(2)} USD). Raise the cap in org settings.`),
      { status: 402 },
    );
  }
  return { spent_cents: spent, cap_cents: org.monthly_spend_cap_cents };
}

export async function orgUsageSummary(sql, orgId) {
  const [org] = await sql`
    SELECT slug, subscription_status, seat_limit, monthly_spend_cap_cents, stripe_customer_id, stripe_subscription_id
    FROM orgs WHERE id = ${orgId} LIMIT 1
  `;
  const byKind = await sql`
    SELECT kind, COUNT(*)::int AS calls, COALESCE(SUM(units), 0)::float8 AS total_units,
           COALESCE(SUM(estimated_cost_cents), 0)::int AS cost_cents
    FROM usage_events
    WHERE org_id = ${orgId} AND created_at >= date_trunc('month', NOW())
    GROUP BY kind
    ORDER BY kind ASC
  `;
  const byRepo = await sql`
    SELECT COALESCE(r.full_name, '(unassigned)') AS repo,
           COUNT(*)::int AS calls,
           COALESCE(SUM(u.estimated_cost_cents), 0)::int AS cost_cents
    FROM usage_events u
    LEFT JOIN repositories r ON r.id = u.repository_id
    WHERE u.org_id = ${orgId} AND u.created_at >= date_trunc('month', NOW())
    GROUP BY r.full_name
    ORDER BY cost_cents DESC
    LIMIT 20
  `;
  const totalCents = byKind.reduce((acc, row) => acc + Number(row.cost_cents || 0), 0);
  return {
    org: org?.slug,
    subscription_status: org?.subscription_status || "active",
    seat_price_usd: SEAT_PRICE_CENTS / 100,
    seat_limit: org?.seat_limit || 25,
    monthly_spend_cap_cents: org?.monthly_spend_cap_cents || 0,
    monthly_spent_cents: totalCents,
    by_kind: byKind,
    by_repo: byRepo,
  };
}

export async function createCheckoutSession(sql, { orgId, seats = 1, successUrl, cancelUrl, promoCode = null }) {
  const stripe = getStripe();
  if (!stripe || !process.env.STRIPE_PRICE_ID) {
    throw Object.assign(new Error("Stripe is not configured; set STRIPE_SECRET_KEY and STRIPE_PRICE_ID (run npm run stripe:setup)."), { status: 503 });
  }
  const [org] = await sql`SELECT * FROM orgs WHERE id = ${orgId} LIMIT 1`;
  if (!org) throw Object.assign(new Error("Organization not found."), { status: 404 });

  const params = {
    mode: "subscription",
    line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: Math.max(1, Number(seats) || 1) }],
    allow_promotion_codes: true,
    client_reference_id: org.id,
    metadata: { org_id: org.id, org_slug: org.slug },
    success_url: successUrl,
    cancel_url: cancelUrl,
    ...(org.stripe_customer_id ? { customer: org.stripe_customer_id } : {}),
  };

  if (promoCode) {
    const promos = await stripe.promotionCodes.list({ code: promoCode, active: true, limit: 1 });
    if (promos.data[0]) {
      delete params.allow_promotion_codes;
      params.discounts = [{ promotion_code: promos.data[0].id }];
    }
  } else if (process.env.STRIPE_FREE_FOREVER_COUPON_ID) {
    // Allow users to enter the shared 100% discount code during Checkout
    params.allow_promotion_codes = true;
  }

  const checkout = await stripe.checkout.sessions.create(params);
  return { id: checkout.id, url: checkout.url };
}

export async function applyStripeEvent(sql, event) {
  const obj = event.data?.object || {};
  const orgId = obj.metadata?.org_id || obj.client_reference_id;
  if (event.type === "checkout.session.completed" && orgId) {
    await sql`
      UPDATE orgs
      SET stripe_customer_id = COALESCE(${obj.customer || null}, stripe_customer_id),
          stripe_subscription_id = COALESCE(${obj.subscription || null}, stripe_subscription_id),
          subscription_status = 'active',
          updated_at = NOW()
      WHERE id = ${orgId}
    `;
    return { handled: true, orgId, status: "active" };
  }
  if (["customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    const status = event.type === "customer.subscription.deleted" ? "canceled" : (obj.status || "active");
    const seats = obj.items?.data?.[0]?.quantity || null;
    await sql`
      UPDATE orgs
      SET subscription_status = ${status},
          seat_limit = COALESCE(${seats}, seat_limit),
          updated_at = NOW()
      WHERE stripe_subscription_id = ${obj.id}
         OR (${orgId || null}::text IS NOT NULL AND id = ${orgId || null})
    `;
    return { handled: true, subscriptionId: obj.id, status };
  }
  return { handled: false, type: event.type };
}
