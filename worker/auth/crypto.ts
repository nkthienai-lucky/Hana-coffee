const encoder = new TextEncoder();
// Bỏ các ký tự dễ đọc nhầm (0/O, 1/I/L); giống bảng chữ của mã thanh toán.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const hex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

export const sha256 = async (text: string): Promise<string> =>
  hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

export async function hmacHex(secret: string, text: string): Promise<string> {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), algorithm, false, [
    'sign',
  ]);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}

export function sameText(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  return left.length === right.length && crypto.subtle.timingSafeEqual(left, right);
}

export const randomToken = (): string => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);

export function randomCode(length = 8): string {
  const limit = 256 - (256 % ALPHABET.length); // loại byte làm lệch phân bố
  let code = '';
  while (code.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length))) {
      if (byte < limit && code.length < length) code += ALPHABET.charAt(byte % ALPHABET.length);
    }
  }
  return code;
}
