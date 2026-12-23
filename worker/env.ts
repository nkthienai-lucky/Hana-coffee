import type { ShopHub } from './hub/ShopHub';

export interface Env {
  DB: D1Database;
  SHOP_HUB: DurableObjectNamespace<ShopHub>;
  SESSION_SECRET: string;
  /** Chỉ cục bộ và staging ở M0 (SPEC-P0-M0 §2). */
  COUNTER_DEV_TOKEN?: string;
  ENVIRONMENT: string;
  VERSION: string;
}
