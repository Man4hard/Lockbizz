import { z } from "zod";

/** Payment confirmation is mandatory even when a caller bypasses the dialog. */
export const phoneTopupInput = z.object({
  requestId: z.string().uuid(),
  tenantId: z.string().uuid(),
  phones: z.number().int().min(1).max(100000),
  /** This shop's own price per phone; omitted means keep the price already saved for the shop. */
  rate: z.number().min(0).max(100000).optional(),
  paymentReceived: z.literal(true),
  reference: z.string().trim().max(200),
});