#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { getStripe, SEAT_PRICE_CENTS } from "../lib/billing.mjs";

const stripe = getStripe();
if (!stripe) throw new Error("Set STRIPE_SECRET_KEY or STRIPE_API_KEY");

const name = "CleanTake Cloud Seat";
const products = await stripe.products.list({ limit: 100, active: true });
const product = products.data.find((item) => item.name === name) || await stripe.products.create({ name });
const prices = await stripe.prices.list({ product: product.id, active: true, limit: 100 });
const price = prices.data.find((item) => item.unit_amount === SEAT_PRICE_CENTS && item.currency === "usd" &&
  item.recurring?.interval === "month" && item.recurring.interval_count === 1 && item.recurring.usage_type === "licensed") ||
  await stripe.prices.create({ product: product.id, unit_amount: SEAT_PRICE_CENTS, currency: "usd", recurring: { interval: "month" } });

const couponId = "cleantake-first-year-10";
let coupon;
try {
  coupon = await stripe.coupons.retrieve(couponId, { expand: ["applies_to"] });
} catch (error) {
  if (error.code !== "resource_missing") throw error;
  coupon = await stripe.coupons.create({
    id: couponId,
    expand: ["applies_to"],
    name: "CleanTake Cloud — first year free",
    applies_to: { products: [product.id] },
    percent_off: 100,
    duration: "repeating",
    duration_in_months: 12,
    max_redemptions: 10,
  });
}
if (coupon.duration !== "repeating" || coupon.duration_in_months !== 12 || coupon.percent_off !== 100 ||
    coupon.max_redemptions !== 10 || coupon.applies_to?.products.join() !== product.id || !coupon.valid) {
  throw new Error("Check the existing CleanTake first-year coupon before issuing codes.");
}
const codes = await stripe.promotionCodes.list({ coupon: coupon.id, limit: 2 });
const promo = codes.data[0] || await stripe.promotionCodes.create({
  coupon: coupon.id,
  code: process.env.PROMO_CODE || `CTYEAR${randomBytes(5).toString("hex").toUpperCase()}`,
  max_redemptions: 10,
});
if (codes.data.length > 1 || !promo.active || promo.max_redemptions !== 10) throw new Error("Check existing first-year promotion codes.");
console.log(JSON.stringify({ STRIPE_PRICE_ID: price.id, STRIPE_PROMO_CODE: promo.code, STRIPE_PROMO_CODE_ID: promo.id }, null, 2));
