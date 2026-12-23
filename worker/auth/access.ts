import type { Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { AppError } from '../../shared/errors';
import { cookieOptions, type App } from '../http';
import { findDevice, isOwner, type Device } from '../repo/auth';
import { verify } from '../session';
import { sha256 } from './crypto';

export const DEVICE_COOKIE = 'hc_device';
// Trình duyệt giới hạn cookie tối đa 400 ngày; quyền thật sự nằm ở bảng devices.
const DEVICE_MAX_AGE = 400 * 24 * 60 * 60;

export const setDeviceCookie = (c: Context<App>, token: string): void => {
  setCookie(c, DEVICE_COOKIE, token, cookieOptions(c, DEVICE_MAX_AGE));
};

export async function requireDevice(c: Context<App>): Promise<Device> {
  const token = getCookie(c, DEVICE_COOKIE);
  if (!token) throw new AppError('HC-AUTH-101');
  const device = await findDevice(c.env.DB, await sha256(token));
  if (!device) throw new AppError('HC-AUTH-101');
  if (device.revokedAt !== null) throw new AppError('HC-AUTH-105');
  return device;
}

export const allowedEmails = (list: string | undefined): string[] =>
  (list ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/** Phiên Google bị bỏ qua trên máy quầy (BR-20). */
export async function requireOwner(c: Context<App>): Promise<void> {
  if (getCookie(c, DEVICE_COOKIE)) throw new AppError('HC-AUTH-104');
  const session = await verify(c.env.SESSION_SECRET, getCookie(c, 'hc_owner'), 'owner');
  const listed = session && allowedEmails(c.env.OWNER_EMAILS).includes(session.email);
  if (!listed || !(await isOwner(c.env.DB, session.sub))) throw new AppError('HC-AUTH-101');
}

/** Quyền "Admin": phiên Google ngoài quầy, hoặc máy quầy đã nhập mã (SPEC-API-01 §2). */
export async function requireAdmin(c: Context<App>): Promise<string> {
  if (!getCookie(c, DEVICE_COOKIE)) {
    await requireOwner(c);
    return 'admin';
  }
  const device = await requireDevice(c);
  const admin = await verify(c.env.SESSION_SECRET, getCookie(c, 'hc_admin'), 'admin');
  if (admin?.deviceId !== device.id) throw new AppError('HC-AUTH-104');
  return `device:${device.id}`; // BR-19: biết máy nào đã sửa
}
