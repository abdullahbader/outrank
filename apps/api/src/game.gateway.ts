import { Logger } from '@nestjs/common';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit,
  SubscribeMessage, WebSocketGateway,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { GameError, hashToken } from './auth';
import { ChatService } from './chat.service';
import { GamesService } from './games.service';
import { PrismaService } from './prisma.service';
import { RealtimeService, type SocketIdentity } from './realtime.service';
import { actionMessage } from './schemas';

type Ack = (r: unknown) => void;

/**
 * TV screen relay. The host's phone opens a TV session and gets a short code; a TV (any browser)
 * watches that code. The phone sends the public picture of the game (no host-only answers) after
 * every change, and the server passes it on. Kept in memory only; works for online and one-phone
 * games alike, because the phone does the sending.
 *
 * Easier way (the TV page at /tv): the TV asks for a short code itself and shows it big; the host
 * types that code on the phone, which claims the screen. Nobody has to type on the TV.
 */
const TV_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TV_IDLE_MS = 12 * 60 * 60 * 1000;
const TV_SCREEN_IDLE_MS = 30 * 60 * 1000; // a TV showing its code, no phone yet (it refreshes every 10 minutes)
const tvSessions = new Map<string, { deviceId: string | null; last: unknown; at: number }>();
const tvRoom = (code: string) => `tv:${code}`;
function newTvCode(length = 5) {
  for (;;) {
    const c = Array.from({ length }, () => TV_ALPHABET[Math.floor(Math.random() * TV_ALPHABET.length)]).join('');
    if (!tvSessions.has(c)) return c;
  }
}
function sweepTv() {
  const now = Date.now();
  for (const [c, v] of tvSessions) if (now - v.at > (v.deviceId ? TV_IDLE_MS : TV_SCREEN_IDLE_MS)) tvSessions.delete(c);
}

@WebSocketGateway({ cors: { origin: true }, pingInterval: 10_000, pingTimeout: 8_000 })
export class GameGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly log = new Logger('Gateway');

  constructor(
    private readonly prisma: PrismaService,
    private readonly games: GamesService,
    private readonly realtime: RealtimeService,
    private readonly chat: ChatService,
  ) {}

  afterInit(server: Server) { this.realtime.server = server; }

  async handleConnection(socket: Socket) {
    if ((socket.handshake.auth as { tv?: unknown } | undefined)?.tv === true) return; // the TV page: watches only
    const id = await this.deviceOf(socket);
    if (!id) { socket.emit('error', { error: 'UNKNOWN_DEVICE' }); socket.disconnect(true); }
  }

  /** Resolve the device once per socket. Messages can arrive before handleConnection finishes. */
  private deviceOf(socket: Socket): Promise<string | null> {
    if (!socket.data.devicePromise) {
      const token = (socket.handshake.auth as { token?: string } | undefined)?.token;
      socket.data.devicePromise = (async () => {
        if (!token) return null;
        const d = await this.prisma.device.findUnique({ where: { tokenHash: hashToken(token) } });
        return d?.id ?? null;
      })();
    }
    return socket.data.devicePromise;
  }

  async handleDisconnect(socket: Socket) {
    const ident = socket.data.ident as SocketIdentity | undefined;
    if (!ident) return;
    // Let the room settle, then tell everyone who is online now.
    setTimeout(async () => {
      const p = await this.realtime.presence(ident.gameId);
      if (ident.role === 'host' && !p.hostOnline) await this.games.onHostPresence(ident.gameId, false);
      await this.games.broadcast(ident.gameId, [{ type: 'presence' }]);
    }, 50);
  }

  /** Join the game's live channel and get a fresh snapshot (also used after every reconnect). */
  @SubscribeMessage('game:subscribe')
  async subscribe(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string }) {
    try {
      const deviceId = await this.deviceOf(socket);
      if (!deviceId) return { ok: false, error: 'UNKNOWN_DEVICE' };
      if (typeof body?.gameId !== 'string') return { ok: false, error: 'INVALID_INPUT' };
      const { viewer } = await this.games.actorFor(body.gameId, deviceId);
      const prev = socket.data.ident as SocketIdentity | undefined;
      if (prev && prev.gameId !== body.gameId) await socket.leave(this.realtime.room(prev.gameId));
      socket.data.ident = {
        deviceId,
        gameId: body.gameId,
        role: viewer.role,
        playerId: viewer.role === 'player' ? viewer.playerId : null,
      } satisfies SocketIdentity;
      await socket.join(this.realtime.room(body.gameId));
      if (viewer.role === 'host') await this.games.onHostPresence(body.gameId, true);
      await this.games.broadcast(body.gameId, [{ type: 'presence' }]);
      const view = await this.games.view(body.gameId, viewer);
      return { ok: true, version: view.version, view };
    } catch (e) {
      return { ok: false, error: errorCode(e) };
    }
  }

  // ───────────── chat and reactions (only for phones subscribed to this game)

  @SubscribeMessage('chat:history')
  async chatHistory(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string }) {
    try { return { ok: true, ...(await this.chat.history(identOf(socket, body?.gameId).gameId)) }; } catch (e) { return { ok: false, error: errorCode(e) }; }
  }

  @SubscribeMessage('chat:send')
  async chatSend(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string; text?: unknown }) {
    try { return { ok: true, message: await this.chat.send(identOf(socket, body?.gameId), body?.text) }; } catch (e) { return { ok: false, error: errorCode(e) }; }
  }

  @SubscribeMessage('chat:delete')
  async chatDelete(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string; messageId?: unknown }) {
    try { await this.chat.remove(identOf(socket, body?.gameId), body?.messageId); return { ok: true }; } catch (e) { return { ok: false, error: errorCode(e) }; }
  }

  @SubscribeMessage('chat:report')
  async chatReport(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string; messageId?: unknown }) {
    try { await this.chat.report(identOf(socket, body?.gameId), body?.messageId); return { ok: true }; } catch (e) { return { ok: false, error: errorCode(e) }; }
  }

  @SubscribeMessage('chat:mute')
  async chatMute(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string; playerId?: unknown; muted?: unknown }) {
    try { await this.chat.mute(identOf(socket, body?.gameId), body?.playerId, body?.muted); return { ok: true }; } catch (e) { return { ok: false, error: errorCode(e) }; }
  }

  @SubscribeMessage('react')
  async react(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string; emoji?: unknown }) {
    try { await this.chat.react(identOf(socket, body?.gameId), body?.emoji); return { ok: true }; } catch (e) { return { ok: false, error: errorCode(e) }; }
  }

  @SubscribeMessage('fun:play')
  async funPlay(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string; sound?: unknown }) {
    try { return { ok: true, ...(await this.chat.fun(identOf(socket, body?.gameId), body?.sound)) }; } catch (e) { return { ok: false, error: errorCode(e) }; }
  }

  @SubscribeMessage('fun:status')
  funStatus(@ConnectedSocket() socket: Socket, @MessageBody() body: { gameId?: string }) {
    try { return { ok: true, ...this.chat.funLeft(identOf(socket, body?.gameId)) }; } catch (e) { return { ok: false, error: errorCode(e) }; }
  }

  // ───────────── TV screen (see tvSessions above)

  /** Host phone: start (or keep) a TV session. Returns its code. With pair: the code shown on a TV
   * (the TV page made it), which this phone takes over. */
  @SubscribeMessage('tv:open')
  async tvOpen(@ConnectedSocket() socket: Socket, @MessageBody() body: { code?: unknown; pair?: unknown }) {
    const deviceId = await this.deviceOf(socket);
    if (!deviceId) return { ok: false, error: 'UNKNOWN_DEVICE' };
    sweepTv();
    const wanted = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
    const old = wanted ? tvSessions.get(wanted) : undefined;
    if (old && old.deviceId === deviceId) { old.at = Date.now(); return { ok: true, code: wanted }; }
    if (body?.pair === true) {
      // Typed from the TV: the screen is in the room, so whoever reads it may use it (the newest phone wins).
      if (!old) return { ok: false, error: 'TV_NOT_FOUND' };
      old.deviceId = deviceId;
      old.at = Date.now();
      return { ok: true, code: wanted };
    }
    const code = newTvCode();
    tvSessions.set(code, { deviceId, last: null, at: Date.now() });
    return { ok: true, code };
  }

  /** Host phone: the newest public picture of the game, plus what just happened (for animations). */
  @SubscribeMessage('tv:push')
  async tvPush(@ConnectedSocket() socket: Socket, @MessageBody() body: { code?: unknown; view?: unknown; events?: unknown }) {
    const deviceId = await this.deviceOf(socket);
    const s = typeof body?.code === 'string' ? tvSessions.get(body.code) : undefined;
    if (!s || s.deviceId !== deviceId) return { ok: false, error: 'TV_NOT_FOUND' };
    s.last = body.view ?? null;
    s.at = Date.now();
    this.realtime.server?.to(tvRoom(body.code as string)).emit('tv:view', { view: body.view, events: Array.isArray(body.events) ? body.events : [] });
    const watching = (await this.realtime.server?.in(tvRoom(body.code as string)).fetchSockets())?.length ?? 0;
    return { ok: true, watching };
  }

  /** TV page: get a code to show (or keep the one it has) and wait for a phone to take it. */
  @SubscribeMessage('tv:screen')
  async tvScreen(@ConnectedSocket() socket: Socket, @MessageBody() body: { code?: unknown }) {
    sweepTv();
    const asked = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
    // The TV keeps its code across reloads and blips (it only shows the public picture anyway).
    let code = /^[A-Z2-9]{4}$/.test(asked) ? asked : '';
    if (!code && socket.data.tvCode) code = socket.data.tvCode;
    if (!code) code = newTvCode(4);
    const s = tvSessions.get(code) ?? { deviceId: null, last: null, at: 0 };
    s.at = Date.now();
    tvSessions.set(code, s);
    socket.data.tvCode = code;
    await socket.join(tvRoom(code));
    return { ok: true, code, view: s.last };
  }

  /** Host phone: stop showing on that TV. The TV goes back to showing its code. */
  @SubscribeMessage('tv:close')
  async tvClose(@ConnectedSocket() socket: Socket, @MessageBody() body: { code?: unknown }) {
    const deviceId = await this.deviceOf(socket);
    const s = typeof body?.code === 'string' ? tvSessions.get(body.code) : undefined;
    if (!s || !deviceId || s.deviceId !== deviceId) return { ok: false };
    if (body.code && (body.code as string).length === 4) { s.deviceId = null; s.last = null; s.at = Date.now(); }
    else tvSessions.delete(body.code as string);
    this.realtime.server?.to(tvRoom(body.code as string)).emit('tv:view', { view: null, events: [] });
    return { ok: true };
  }

  /** TV: watch a code. Gets the latest picture straight away. */
  @SubscribeMessage('tv:watch')
  async tvWatch(@ConnectedSocket() socket: Socket, @MessageBody() body: { code?: unknown }) {
    const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
    const s = tvSessions.get(code);
    if (!s) return { ok: false, error: 'TV_NOT_FOUND' };
    await socket.join(tvRoom(code));
    return { ok: true, view: s.last };
  }

  @SubscribeMessage('game:action')
  async action(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    try {
      const deviceId = await this.deviceOf(socket);
      if (!deviceId) return { ok: false, error: 'UNKNOWN_DEVICE' };
      const msg = actionMessage.safeParse(body);
      if (!msg.success) return { ok: false, error: 'INVALID_INPUT' };
      const { gameId, clientActionId, action } = msg.data;
      const { actor } = await this.games.actorFor(gameId, deviceId);
      return await this.games.runAction(gameId, actor, action as never, `${deviceId}:${clientActionId}`);
    } catch (e) {
      this.log.debug(`action failed: ${String(e)}`);
      return { ok: false, error: errorCode(e) };
    }
  }
}

function identOf(socket: Socket, gameId: unknown): SocketIdentity {
  const ident = socket.data.ident as SocketIdentity | undefined;
  if (!ident || ident.gameId !== gameId) throw new GameError('NOT_IN_GAME');
  return ident;
}

function errorCode(e: unknown): string {
  if (e instanceof GameError) return ((e.getResponse() as { error?: string }).error) ?? 'ERROR';
  return 'SERVER_ERROR';
}
