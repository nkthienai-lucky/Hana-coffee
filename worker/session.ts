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
export interface DeviceSession {
  kind: 'device';
  exp: number;
}

export async function sign(secret: string, payload: GuestSession | DeviceSession): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(mac))}`;
}

export async function verify<K extends (GuestSession | DeviceSession)['kind']>(
  secret: string,
  token: string | undefined,
  kind: K,
): Promise<Extract<GuestSession | DeviceSession, { kind: K }> | null> {
  const [body, mac] = token?.split('.') ?? [];
  if (!body || !mac) return null;
  try {
    const key = await hmacKey(secret);
    const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(mac), encoder.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as
      GuestSession | DeviceSession;
    if (payload.kind !== kind || payload.exp < Date.now()) return null;
    return payload as Extract<GuestSession | DeviceSession, { kind: K }>;
  } catch {
    return null;
  }
}
