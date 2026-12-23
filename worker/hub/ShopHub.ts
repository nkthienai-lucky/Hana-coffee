import { DurableObject } from 'cloudflare:workers';
import type { LiveMessage } from '../../shared/api';
import type { Env } from '../env';

/** Chỉ phát tín hiệu "có thay đổi"; không lưu đơn (ADR-002). */
export class ShopHub extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  override fetch(request: Request): Response {
    const tags = new URL(request.url).searchParams.getAll('tag');
    if (tags.length === 0) return new Response(null, { status: 400 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], tags);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** Máy bị thu hồi: đóng kết nối đang mở (SPEC-API-01 §3). */
  kick(deviceId: string): void {
    for (const socket of this.ctx.getWebSockets(`device:${deviceId}`)) {
      // Trình duyệt chỉ báo đóng sau khi bắt tay xong (cục bộ mất khoảng 10 giây), nên gửi tín hiệu
      // trước để máy tải lại và nhận HC-AUTH-105 ngay.
      try {
        socket.send(JSON.stringify({ v: 1, type: 'shop.changed', version: Date.now() }));
        socket.close(4401, 'revoked');
      } catch {
        // Kết nối đã đóng.
      }
    }
  }

  broadcast(message: LiveMessage, guestId: string | null): void {
    const sockets = this.ctx.getWebSockets('counter');
    if (guestId) sockets.push(...this.ctx.getWebSockets(`guest:${guestId}`));
    this.send(sockets, message);
  }

  /** Thực đơn và công tắc nhận đơn liên quan tới mọi máy (SPEC-API-01 §3). */
  broadcastAll(message: LiveMessage): void {
    this.send(this.ctx.getWebSockets(), message);
  }

  private send(sockets: WebSocket[], message: LiveMessage): void {
    const text = JSON.stringify(message);
    for (const socket of sockets) {
      try {
        socket.send(text);
      } catch {
        // Kết nối đã đóng; máy sẽ tự tải lại khi nối lại.
      }
    }
  }

  override webSocketClose(socket: WebSocket): void {
    try {
      socket.close(1000);
    } catch {
      // đã đóng
    }
  }
}
