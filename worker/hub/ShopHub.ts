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
    const tag = new URL(request.url).searchParams.get('tag');
    if (!tag) return new Response(null, { status: 400 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [tag]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  broadcast(message: LiveMessage, guestId: string | null): void {
    const sockets = this.ctx.getWebSockets('counter');
    if (guestId) sockets.push(...this.ctx.getWebSockets(`guest:${guestId}`));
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
