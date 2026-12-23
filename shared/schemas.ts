import { z } from 'zod';
import { ORDER_STATUSES } from './order';

export const enterSchema = z.strictObject({ code: z.string().min(1).max(64) });

export const createOrderSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        itemId: z.string().min(1).max(64),
        optionIds: z.array(z.string().min(1).max(64)).max(20),
        quantity: z.int().min(1).max(20),
        note: z.string().max(100).optional(),
      }),
    )
    .min(1)
    .max(20),
  note: z.string().max(200).optional(),
  nickname: z.string().max(20).optional(),
  expectedTotal: z.int().min(0),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const transitionSchema = z.strictObject({
  from: z.enum(ORDER_STATUSES),
  to: z.enum(ORDER_STATUSES),
  reason: z
    .string()
    .regex(/^(OUT_OF_STOCK|NO_CUSTOMER|SHOP_CLOSED|OTHER:[\s\S]{1,200})$/)
    .optional(),
});

export const loginSchema = z.strictObject({ token: z.string().min(1).max(200) });

export const activateSchema = z.strictObject({
  code: z.string().min(1).max(16),
  label: z.string().trim().min(1).max(40),
});

export const adminCodeSchema = z.strictObject({ code: z.string().regex(/^\d{6}$/) });
