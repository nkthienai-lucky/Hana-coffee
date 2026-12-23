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
  shop: { name: string };
  acceptingOrders: boolean;
  categories: { id: string; name: string; items: MenuItem[] }[];
}

export interface OrderLine {
  name: string;
  options: { group: string; name: string; priceDelta: number }[];
  unitPrice: number;
  quantity: number;
  note: string | null;
}
export interface Order {
  id: string;
  orderNo: number;
  tableName: string | null;
  serviceType: 'DINE_IN' | 'TAKEAWAY';
  status: OrderStatus;
  paymentStatus: 'UNPAID' | 'PAID' | 'REFUND_DUE' | 'REFUNDED';
  subtotal: number;
  discount: number;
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
}
export interface LiveMessage {
  v: 1;
  type: 'order.created' | 'order.changed' | 'menu.changed' | 'shop.changed';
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
    groupIds: string[];
  }[];
  optionGroups: { id: string; name: string; minSelect: number; maxSelect: number }[];
  options: { id: string; groupId: string; name: string; priceDelta: number; soldOut: boolean }[];
}

export interface DiningTable {
  id: string;
  name: string;
  qrCode: string;
  active: boolean;
  sortOrder: number;
}
