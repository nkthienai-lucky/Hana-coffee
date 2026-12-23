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
  promoCode: z.string().max(20).optional(),
  expectedTotal: z.int().min(0),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const transitionSchema = z.strictObject({
  from: z.enum(ORDER_STATUSES),
  to: z.enum(ORDER_STATUSES),
  reason: z
    .string()
    .regex(/^(OUT_OF_STOCK|NO_CUSTOMER|SHOP_CLOSED|MISTAKE|CUSTOMER_CHANGED|OTHER:[\s\S]{1,200})$/)
    .optional(),
});

export const loginSchema = z.strictObject({ token: z.string().min(1).max(200) });

export const activateSchema = z.strictObject({
  code: z.string().min(1).max(16),
  label: z.string().trim().min(1).max(40),
});

export const adminCodeSchema = z.strictObject({ code: z.string().regex(/^\d{6}$/) });

// Quản lý thực đơn (FR-01). Tiền là số nguyên VND không âm (BR-02).
const name = z.string().trim().min(1).max(60);
const money = z.int().min(0).max(10_000_000);
const order = z.int().min(0).max(10_000);
const id = z.string().min(1).max(64);

export const categorySchema = z.strictObject({
  name,
  sortOrder: order.optional(),
  active: z.boolean().optional(),
});

export const itemSchema = z.strictObject({
  categoryId: id,
  name,
  description: z.string().trim().max(200).nullable().optional(),
  imagePath: z
    .string()
    .regex(/^\/menu\/[\w.-]{1,80}$/)
    .nullable()
    .optional(),
  basePrice: money,
  sortOrder: order.optional(),
  soldOut: z.boolean().optional(),
  active: z.boolean().optional(),
  groupIds: z.array(id).max(10).optional(),
});

export const optionGroupSchema = z.strictObject({
  name,
  minSelect: z.int().min(0).max(10),
  maxSelect: z.int().min(1).max(10),
  active: z.boolean().optional(),
});

export const optionSchema = z.strictObject({
  groupId: id,
  name,
  priceDelta: money,
  isDefault: z.boolean().optional(),
  soldOut: z.boolean().optional(),
  sortOrder: order.optional(),
  active: z.boolean().optional(),
});

export const soldOutSchema = z.strictObject({ soldOut: z.boolean() });
export const acceptingSchema = z.strictObject({ accepting: z.boolean() });

export const tableSchema = z.strictObject({
  name,
  sortOrder: order.optional(),
  active: z.boolean().optional(),
});

const orderFields = createOrderSchema.shape;

export const counterOrderSchema = z
  .strictObject({
    serviceType: z.enum(['DINE_IN', 'TAKEAWAY']),
    tableId: id.optional(),
    items: orderFields.items,
    note: orderFields.note,
    nickname: orderFields.nickname,
    promoCode: orderFields.promoCode,
  })
  // Tại bàn phải có bàn, mang đi thì không.
  .refine((o) => (o.serviceType === 'DINE_IN') === (o.tableId !== undefined));
export type CounterOrderInput = z.infer<typeof counterOrderSchema>;

export const paymentSchema = z.strictObject({
  orderIds: z.array(id).min(1).max(30),
  method: z.enum(['CASH', 'BANK_MANUAL']),
});
export const confirmSchema = z.strictObject({ note: z.string().max(200).optional() });
export const moveSchema = z.strictObject({ tableId: id, merge: z.boolean().optional() });

export const settingsSchema = z.strictObject({
  bank: z
    .strictObject({
      bin: z.string().regex(/^\d{6}$/),
      accountNumber: z.string().regex(/^[0-9A-Za-z]{4,19}$/),
      accountName: z.string().trim().min(1).max(50),
    })
    .nullable(),
});

const epoch = z.int().min(0).nullable().optional();
const minuteOfDay = z.int().min(0).max(1440).nullable().optional();

export const promotionSchema = z.strictObject({
  name,
  kind: z.enum(['PERCENT', 'AMOUNT']),
  value: z.int().min(1).max(10_000_000),
  minTotal: money.optional(),
  code: z
    .string()
    .regex(/^[A-Z0-9]{3,20}$/)
    .nullable()
    .optional(),
  startsAt: epoch,
  endsAt: epoch,
  daysMask: z.int().min(1).max(127).optional(),
  fromMinute: minuteOfDay,
  toMinute: minuteOfDay,
  active: z.boolean().optional(),
});

export const quoteSchema = z.strictObject({
  items: createOrderSchema.shape.items,
  promoCode: z.string().max(20).optional(),
});
export const discountSchema = z.strictObject({
  amount: z.int().min(0).max(100_000_000),
  reason: z.enum(['COMPLAINT', 'REGULAR', 'OTHER']),
});
export const callSchema = z.strictObject({ kind: z.enum(['STAFF', 'BILL']) });

export const openShiftSchema = z.strictObject({ openingCash: z.int().min(0).max(1_000_000_000) });
export const closeShiftSchema = z.strictObject({ countedCash: z.int().min(0).max(1_000_000_000) });

const amount = z.int().min(0).max(1_000_000_000);
export const ingredientSchema = z.strictObject({
  name,
  unit: z.string().trim().min(1).max(10),
  lowThreshold: amount,
});
export const ingredientPatchSchema = z.strictObject({
  name: name.optional(),
  lowThreshold: amount.optional(),
  active: z.boolean().optional(),
});
export const stockMoveSchema = z.strictObject({
  type: z.enum(['RECEIVE', 'COUNT']),
  quantity: amount,
});
export const recipeSchema = z.strictObject({
  lines: z.array(z.strictObject({ ingredientId: id, quantity: amount.min(1) })).max(20),
});

export const shopSchema = z.strictObject({
  name,
  address: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(20).optional(),
});

export const imageSchema = z.strictObject({
  data: z
    .string()
    .max(140_000) // khoảng 100 KB: giải mã vẫn nhẹ CPU trên gói Free
    .refine((value) => value.length % 4 === 0)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
