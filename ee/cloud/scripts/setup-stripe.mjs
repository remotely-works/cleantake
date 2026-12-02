#!/usr/bin/env node
/**
 * Idempotently bootstrap CleanTake Cloud Stripe resources:
 *   1. $20/month per-seat recurring subscription Price
 *   2. 100% off forever Coupon + shareable Promotion Code (default: REMOTELY100)
 *
 * Usage: STRIPE_API_KEY=rk_... [PROMO_CODE=REMOTELY100] node scripts/setup-stripe.mjs
 */
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY || process.env.STRIPE_API_KEY;
if (!key) {
  console.error("Set STRIPE_SECRET_KEY or STRIPE_API_KEY before running setup-stripe.mjs");
  process.exit(1);
}
const promoCode = (process.env.PROMO_CODE || "REMOTELY100").toUpperCase();
const stripe = new Stripe(key);

const existingProducts = await stripe.products.list({ limit: 100, active: true });
let product = existingProducts.data.find((p) => p.name === "CleanTake Cloud Seat");
if (!product) {
  product = await stripe.products.create({
    name: "CleanTake Cloud Seat",
    description: "Organization seat for CleanTake Cloud: shared brand vault, managed ElevenLabs/OpenRouter proxies, versioned storyboards, and 4K PR videos.",
  });
}

const existingPrices = await stripe.prices.list({ product: product.id, active: true, limit: 20 });
let price = existingPrices.data.find((p) => p.unit_amount === 2000 && p.currency === "usd" && p.recurring?.interval === "month");
if (!price) {
  price = await stripe.prices.create({
    product: product.id,
    unit_amount: 2000,
    currency: "usd",
    recurring: { interval: "month" },
    nickname: "CleanTake Cloud — $20/mo per seat",
  });
}

const existingCoupons = await stripe.coupons.list({ limit: 50 });
let coupon = existingCoupons.data.find((c) => c.percent_off === 100 && c.duration === "forever" && c.valid);
if (!coupon) {
  coupon = await stripe.coupons.create({
    name: "CleanTake 100% Forever Partner Discount",
    percent_off: 100,
    duration: "forever",
  });
}

const existingPromos = await stripe.promotionCodes.list({ code: promoCode, active: true, limit: 5 });
let promo = existingPromos.data[0];
if (!promo) {
  promo = await stripe.promotionCodes.create({
    promotion: { type: "coupon", coupon: coupon.id },
    code: promoCode,
  }).catch(() => stripe.promotionCodes.create({ coupon: coupon.id, code: promoCode }));
}

console.log(JSON.stringify({
  STRIPE_PRODUCT_ID: product.id,
  STRIPE_PRICE_ID: price.id,
  STRIPE_FREE_FOREVER_COUPON_ID: coupon.id,
  STRIPE_PROMO_CODE: promo.code,
  STRIPE_PROMO_CODE_ID: promo.id,
}, null, 2));
