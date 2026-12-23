/** Cookie có chữ ký HMAC: `<base64url(json)>.<base64url(mac)>`. */
const encoder = new TextEncoder();

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const fromBase64Url = (text: string): Uint8Array =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

// Giữ khóa đã nạp trong isolate để không nạp lại ở mỗi request.
let cached: { secret: string; key: CryptoKey } | undefined;

async function hmacKey(secret: string): Promise<CryptoKey> {
  if (cached?.secret !== secret) {
    const algorithm = { name: 'HMAC', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), algorithm, false, [
      'sign',
      'verify',
    ]);
    cached = { secret, key };
  }
  return cached.key;
}

export interface GuestSession {
  kind: 'guest';
  guestId: string;
  tableCode: string;
  exp: number;
}
/** Admin đăng nhập Google trên máy của mình. `sub` để đổi tài khoản là hết phiên cũ. */
export interface OwnerSession {
  kind: 'owner';
  sub: string;
  email: string;
  exp: number;
}
/** Quyền admin mở bằng mã trên đúng một máy quầy (BR-20). */
export interface AdminSession {
  kind: 'admin';
  deviceId: string;
  exp: number;
}
/** Chống CSRF cho vòng đăng nhập Google. */
export interface OAuthState {
  kind: 'oauth';
  nonce: string;
  exp: number;
}
export type Session = GuestSession | OwnerSession | AdminSession | OAuthState;

export async function sign(secret: string, payload: Session): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(mac))}`;
}

export async function verify<K extends Session['kind']>(
  secret: string,
  token: string | undefined,
  kind: K,
): Promise<Extract<Session, { kind: K }> | null> {
  const [body, mac] = token?.split('.') ?? [];
  if (!body || !mac) return null;
  try {
    const key = await hmacKey(secret);
    const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(mac), encoder.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as Session;
    if (payload.kind !== kind || payload.exp < Date.now()) return null;
    return payload as Extract<Session, { kind: K }>;
  } catch {
    return null;
  }
}
