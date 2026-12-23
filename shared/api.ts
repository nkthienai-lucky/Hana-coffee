// Kiểu phản hồi theo SPEC-API-01 §2.2
import type { OrderStatus } from './order';

export interface MenuOption {
  id: string;
  name: string;
  priceDelta: number;
  isDefault: boolean;
  soldOut: boolean;
}
export interface MenuOptionGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: MenuOption[];
}
export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  imagePath: string | null;
  basePrice: number;
  soldOut: boolean;
  optionGroups: MenuOptionGroup[];
}
export interface Menu {
  shop: Shop;
  acceptingOrders: boolean;
  /** Mã món được gọi nhiều 14 ngày qua, nhiều nhất trước (BR-38). */
  bestsellers?: string[];
  categories: { id: string; name: string; items: MenuItem[] }[];
}

export interface OrderLine {
  /** Có trong phản hồi của server; dùng để gọi lại món. */
  itemId?: string;
  name: string;
  /** `id` có từ `M2`, để trừ kho theo tùy chọn; đơn cũ không có. */
  options: { id?: string; group: string; name: string; priceDelta: number }[];
  unitPrice: number;
  quantity: number;
  note: string | null;
}
export interface Order {
  id: string;
  orderNo: number;
  tableName: string | null;
  tableId: string | null;
  serviceType: 'DINE_IN' | 'TAKEAWAY';
  status: OrderStatus;
  paymentStatus: 'UNPAID' | 'PAID' | 'REFUND_DUE' | 'REFUNDED';
  subtotal: number;
  discount: number;
  promotionName: string | null;
  total: number;
  note: string | null;
  nickname: string | null;
  createdAt: number;
  updatedAt: number;
  items: OrderLine[];
}
export interface Board {
  acceptingOrders: boolean;
  calls: { id: string; tableName: string; kind: 'STAFF' | 'BILL'; createdAt: number }[];
  orders: Order[];
  /** Nguyên liệu sắp hết (BR-34). */
  lowStock: string[];
}
export interface LiveMessage {
  v: 1;
  type:
    | 'order.created'
    | 'order.changed'
    | 'payment.changed'
    | 'call.changed'
    | 'menu.changed'
    | 'shop.changed';
  orderId?: string;
  version: number;
}

/** Toàn bộ thực đơn kể cả mục đang ẩn, cho màn quản lý. */
export interface AdminMenu {
  categories: { id: string; name: string; sortOrder: number; active: boolean }[];
  items: {
    id: string;
    categoryId: string;
    name: string;
    basePrice: number;
    sortOrder: number;
    soldOut: boolean;
    active: boolean;
    imagePath: string | null;
    description: string | null;
    groupIds: string[];
  }[];
  optionGroups: {
    id: string;
    name: string;
    minSelect: number;
    maxSelect: number;
    active: boolean;
  }[];
  options: {
    id: string;
    groupId: string;
    name: string;
    priceDelta: number;
    soldOut: boolean;
    active: boolean;
  }[];
}

export interface DiningTable {
  id: string;
  name: string;
  qrCode: string;
  active: boolean;
  sortOrder: number;
}

export interface Payment {
  id: string;
  payCode: string;
  method: 'CASH' | 'BANK_MANUAL';
  amount: number;
  status: 'WAITING' | 'PAID' | 'VOID';
  vietQr: string | null;
  orderIds: string[];
}
export interface Checkout {
  tables: {
    id: string;
    name: string;
    session: { id: string; openedAt: number } | null;
    orders: Order[];
  }[];
  /** Mang đi chưa trả. */
  takeaway: Order[];
  payments: Payment[];
}

export interface BankAccount {
  bin: string;
  accountNumber: string;
  accountName: string;
}

export interface Quote {
  subtotal: number;
  discount: number;
  promotionName: string | null;
  total: number;
}
export interface Slip {
  shopName: string;
  shopAddress?: string | undefined;
  shopPhone?: string | undefined;
  title: string;
  orders: Order[];
}

export interface DailyReport {
  date: string;
  cash: number;
  bank: number;
  refunded: number;
  net: number;
  orderCount: number;
  cancelledCount: number;
  reviewCount: number;
  topItems: { name: string; quantity: number; amount: number }[];
}
export interface ShiftSummary {
  id: string;
  openedAt: number;
  closedAt: number | null;
  openingCash: number;
  countedCash: number | null;
  expectedCash: number;
  /** `null` khi ca chưa chốt. */
  difference: number | null;
}

export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  stock: number;
  lowThreshold: number;
  active: boolean;
}
export interface Inventory {
  ingredients: Ingredient[];
  recipes: {
    ownerType: 'ITEM' | 'OPTION';
    ownerId: string;
    ingredientId: string;
    quantity: number;
  }[];
}

export interface Shop {
  name: string;
  address?: string;
  phone?: string;
}
