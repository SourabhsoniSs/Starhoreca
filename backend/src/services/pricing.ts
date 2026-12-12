import type { Types } from "mongoose";
import { CustomerPrice } from "../models/Catalog.js";
import { User } from "../models/User.js";
import { round2 } from "../utils/http.js";

export type PriceSource = "base" | "slab" | "discount" | "customer";

interface PriceableProduct {
  _id: Types.ObjectId;
  price: number;
  slabs?: { minQty: number; price: number }[] | null;
}

export interface PricingContext {
  discountPercent: number;
  overrides: Map<string, number>;
}

/** Loads the customer's group discount and negotiated prices once per request. */
export const loadPricingContext = async (
  customerId: string | undefined,
  productIds?: Types.ObjectId[],
  /** the customer, if the caller already loaded it (saves a lookup) */
  preloaded?: { role?: string | null; discountPercent?: number | null }
): Promise<PricingContext> => {
  if (!customerId) return { discountPercent: 0, overrides: new Map() };
  const now = new Date();
  const [user, prices] = await Promise.all([
    preloaded ?? User.findById(customerId).select("discountPercent role verification").lean(),
    CustomerPrice.find({
      customer: customerId,
      ...(productIds ? { product: { $in: productIds } } : {}),
      $or: [{ validTill: null }, { validTill: { $gte: now } }],
    }).lean(),
  ]);
  if (!user || user.role !== "customer") return { discountPercent: 0, overrides: new Map() };
  return {
    discountPercent: user.discountPercent ?? 0,
    overrides: new Map(prices.map((p) => [String(p.product), p.price])),
  };
};

/**
 * Price for one unit, given the quantity being bought.
 * A negotiated customer price always wins; otherwise the cheapest of
 * base price, applicable quantity slab and group discount.
 */
export const unitPriceFor = (
  product: PriceableProduct,
  qty: number,
  ctx: PricingContext
): { unitPrice: number; source: PriceSource } => {
  const override = ctx.overrides.get(String(product._id));
  if (override !== undefined) return { unitPrice: override, source: "customer" };

  let best = { unitPrice: product.price, source: "base" as PriceSource };
  const slab = (product.slabs ?? [])
    .filter((s) => qty >= s.minQty)
    .sort((a, b) => b.minQty - a.minQty)[0];
  if (slab && slab.price < best.unitPrice) best = { unitPrice: slab.price, source: "slab" };
  if (ctx.discountPercent > 0) {
    const discounted = round2(product.price * (1 - ctx.discountPercent / 100));
    if (discounted < best.unitPrice) best = { unitPrice: discounted, source: "discount" };
  }
  return best;
};

/**
 * Splits a line amount into taxable value and GST components.
 * Each part is derived from the already-rounded others, so on every invoice line
 * taxable + CGST + SGST (or + IGST) equals the line total to the paisa.
 */
export const gstBreakup = (
  amount: number,
  gstRate: number,
  pricesIncludeGst: boolean,
  interState: boolean
) => {
  const rate = gstRate / 100;
  let taxable: number;
  let tax: number;
  if (pricesIncludeGst) {
    const total = round2(amount);
    taxable = round2(total / (1 + rate));
    tax = round2(total - taxable);
  } else {
    taxable = round2(amount);
    tax = round2(taxable * rate);
  }
  const cgst = interState ? 0 : round2(tax / 2);
  return {
    taxableValue: taxable,
    cgst,
    sgst: interState ? 0 : round2(tax - cgst),
    igst: interState ? tax : 0,
    lineTotal: round2(taxable + tax),
  };
};
