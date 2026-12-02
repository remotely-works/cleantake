#!/usr/bin/env node
/**
 * Bootstrap CleanTake Cloud Stripe resources:
 *   1. $20/month per-seat recurring subscription Price
 *   2. 100% off forever Coupon + shareable Promotion Code (default: REMOTELY100)
 *
 * Usage: STRIPE_SECRET_KEY=sk_... [PROMO_CODE=REMOTELY100] node scripts/setup-stripe.mjs
 */
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error("Set STRIPE_SECRET_KEY before running setup-stripe.mjs");
  process.exit(1);
}
const promoCode = (process.env.PROMO_CODE || "REMOTELY100").toUpperCase();
const stripe = new Stripe(key);

const product = await stripe.products.create({
  name: "CleanTake Cloud Seat",
  description: "Organization seat for CleanTake Cloud: shared brand vault, managed ElevenLabs/OpenRouter proxies, versioned storyboards, and 4K PR videos.",
});

const price = await stripe.prices.create({
  product: product.id,
  unit_amount: 2000,
  currency: "usd",
  recurring: { interval: "month" },
  nickname: "CleanTake Cloud — $20/mo per seat",
});

const coupon = await stripe.coupons.create({
  name: "CleanTake 100% Forever Partner Discount",
  percent_off: 100,
  duration: "forever",
});

const promo = await stripe.promotionCodes.create({
  coupon: coupon.id,
  code: promoCode,
});

console.log(JSON.stringify({
  STRIPE_PRODUCT_ID: product.id,
  STRIPE_PRICE_ID: price.id,
  STRIPE_FREE_FOREVER_COUPON_ID: coupon.id,
  STRIPE_PROMO_CODE: promo.code,
  STRIPE_PROMO_CODE_ID: promo.id,
}, null, 2));
