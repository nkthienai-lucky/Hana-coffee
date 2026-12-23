import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { AppError } from '../../shared/errors';
import { allowedEmails, DEVICE_COOKIE } from '../auth/access';
import { randomToken } from '../auth/crypto';
import { cookieOptions, type App } from '../http';
import { saveOwner } from '../repo/auth';
import { sign, verify } from '../session';

const OWNER_MAX_AGE = 7 * 24 * 60 * 60;

export const google = new Hono<App>();

function config(c: Context<App>) {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, OWNER_EMAILS: emails } = c.env;
  if (!id || !secret || !emails) throw new AppError('HC-SYS-905');
  const allowed = allowedEmails(emails);
  const redirectUri = `${new URL(c.req.url).origin}/api/auth/google/callback`;
  return { id, secret, allowed, redirectUri };
}

google.get('/start', async (c) => {
  if (getCookie(c, DEVICE_COOKIE)) throw new AppError('HC-AUTH-104'); // BR-20
  const { id, redirectUri } = config(c);
  const nonce = randomToken();
  const state = await sign(c.env.SESSION_SECRET, {
    kind: 'oauth',
    nonce,
    exp: Date.now() + 10 * 60_000,
  });
  setCookie(c, 'hc_oauth', state, cookieOptions(c, 10 * 60));
  const query = new URLSearchParams({
    client_id: id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email',
    state: nonce,
    prompt: 'select_account',
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`);
});

interface IdToken {
  iss: string;
  aud: string;
  exp: number;
  sub: string;
  email?: string;
  email_verified?: boolean;
}

/**
 * Token nhận thẳng từ máy chủ Google qua TLS nên không cần kiểm chữ ký;
 * vẫn kiểm nơi phát hành, người nhận và hạn dùng.
 */
function readIdToken(token: string): IdToken {
  const part = token.split('.')[1] ?? '';
  return JSON.parse(atob(part.replaceAll('-', '+').replaceAll('_', '/'))) as IdToken;
}

google.get('/callback', async (c) => {
  if (getCookie(c, DEVICE_COOKIE)) throw new AppError('HC-AUTH-104');
  const { id, secret, allowed, redirectUri } = config(c);
  const state = await verify(c.env.SESSION_SECRET, getCookie(c, 'hc_oauth'), 'oauth');
  deleteCookie(c, 'hc_oauth', { path: '/' });
  const code = c.req.query('code');
  if (!state || !code || c.req.query('state') !== state.nonce) {
    return c.redirect('/chu?loi=HC-AUTH-101');
  }
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: id,
      client_secret: secret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  if (!response.ok) return c.redirect('/chu?loi=HC-AUTH-101');
  const { id_token: idToken } = await response.json<{ id_token: string }>();
  const claims = readIdToken(idToken);
  const email = claims.email?.toLowerCase() ?? '';
  const valid =
    ['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) &&
    claims.aud === id &&
    claims.exp * 1000 > Date.now() &&
    claims.email_verified === true &&
    allowed.includes(email);
  if (!valid) return c.redirect('/chu?loi=HC-AUTH-104');
  await saveOwner(c.env.DB, claims.sub, Date.now());
  const session = await sign(c.env.SESSION_SECRET, {
    kind: 'owner',
    sub: claims.sub,
    email,
    exp: Date.now() + OWNER_MAX_AGE * 1000,
  });
  setCookie(c, 'hc_owner', session, cookieOptions(c, OWNER_MAX_AGE));
  return c.redirect('/chu');
});

google.post('/logout', (c) => {
  deleteCookie(c, 'hc_owner', { path: '/' });
  return c.json({ ok: true });
});
