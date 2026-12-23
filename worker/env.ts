import type { ShopHub } from './hub/ShopHub';

export interface Env {
  DB: D1Database;
  SHOP_HUB: DurableObjectNamespace<ShopHub>;
  SESSION_SECRET: string;
  /** Khóa HMAC của mã admin (ADR-007). */
  PIN_PEPPER: string;
  /** Chỉ cục bộ và staging ở M0 (SPEC-P0-M0 §2). */
  COUNTER_DEV_TOKEN?: string;
  ENVIRONMENT: string;
  /** Ba giá trị sau cần cho đăng nhập Google của admin (DOC-06 §4). */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Danh sách email được phép, cách nhau bằng dấu phẩy. */
  OWNER_EMAILS?: string;
  /** Zalo Bot (ADR-006); chưa cài thì báo cáo chỉ xem trong app. */
  ZALO_BOT_TOKEN?: string;
  ZALO_WEBHOOK_SECRET?: string;
  ASSETS: Fetcher;
  /** Khi đổi tên miền: các host cũ (cách nhau bằng dấu phẩy) và địa chỉ mới (BR-22). */
  LEGACY_HOSTS?: string;
  APP_ORIGIN?: string;
  VERSION: string;
}
