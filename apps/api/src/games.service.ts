import { randomBytes, randomInt } from 'node:crypto';
import { HttpStatus, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  apply, buildView, createGame, finalSummary, selectQuestions, shuffle, wildForTarget,
  type Action, type Actor, type GameEvent, type GameState, type Viewer,
} from '@outrank/shared';
import { GameError, hashToken, newToken } from './auth';
import { config } from './config';
import { ContentService } from './content.service';
import { PrismaService } from './prisma.service';
import { RealtimeService } from './realtime.service';

const BOT_COLORS = ['#3F8F65', '#75AFC5', '#E8C66A', '#D4876F', '#8E7CC3', '#5E9E8F', '#C8614F', '#6F8FB8', '#B5A04A', '#A0789A'];
const BOT_EMOJI = ['🦊', '🐼', '🦁', '🐸', '🐵', '🦉', '🐯', '🐨', '🐙', '🦄'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const randomCode = (n: number) => Array.from({ length: n }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export type ActionResult = { ok: true; version: number } | { ok: false; error: string };

type Tx = Prisma.TransactionClient;
/** The columns a broadcast needs (state as stored, or as just written). */
type GameRow = { id: string; code: string; version: number; state: unknown; hostDeviceId: string; isPublic: boolean };

@Injectable()
export class GamesService implements OnModuleInit {
  private readonly log = new Logger('Games');
  private joinAttempts = new Map<string, number[]>();
  /** One countdown alarm per game (server clock). */
  private alarms = new Map<string, NodeJS.Timeout>();
  /** Finished game → the rematch made from it (a second tap returns the same one). */
  private rematches = new Map<string, string>();
  /** Dev-only practice games: the phone practising as a player, and the autopilot timer. */
  private practice = new Map<string, { playerDeviceId: string; timer?: NodeJS.Timeout }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentService,
    private readonly realtime: RealtimeService,
  ) {}

  // ───────────── setup

  /** After a restart, pick up the countdowns of games still being played. */
  async onModuleInit() {
    const games = await this.prisma.game.findMany({ where: { status: 'playing' }, select: { id: true, state: true } });
    for (const g of games) this.scheduleTimer(g.id, g.state as unknown as GameState);
  }

  async create(deviceId: string, categories: string[], answerSeconds = 30, hostOnly = false, targetScore?: number, isPublic = false) {
    await this.closeOtherGames(deviceId);
    const target = targetScore ?? config.targetScore;
    const t = config.timerTestSeconds;
    const state = createGame({
      now: Date.now(),
      categories,
      config: {
        minQuestions: config.minQuestions, maxPlayers: config.maxPlayers, targetScore: target, wildMultiplier: wildForTarget(target),
        answerSeconds: t && answerSeconds ? t : answerSeconds,
        ...(t ? { streakSeconds: t, nextSeconds: t } : {}),
        ...(hostOnly ? { hostOnly: true } : {}),
      },
    });
    const recovery = randomCode(8);
    for (let i = 0; i < 10; i++) {
      try {
        const game = await this.prisma.game.create({
          data: {
            code: randomCode(6),
            hostDeviceId: deviceId,
            categories,
            state: state as unknown as Prisma.InputJsonValue,
            hostRecoveryHash: hashToken(recovery),
            isPublic: isPublic && !hostOnly,
          },
        });
        return { gameId: game.id, code: game.code, hostRecoveryCode: recovery };
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue; // code clash, retry
        throw e;
      }
    }
    throw new GameError('CODE_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
  }

  async byCode(code: string) {
    const game = await this.prisma.game.findFirst({
      where: { code: code.trim().toUpperCase(), status: { in: ['lobby', 'playing'] } },
      include: { host: { select: { displayName: true } } },
    });
    if (!game) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    const s = game.state as unknown as GameState;
    if (s.config.hostOnly) throw new GameError('HOST_ONLY_GAME');
    return {
      gameId: game.id,
      code: game.code,
      status: game.status,
      hostName: game.host.displayName,
      categories: s.categories,
      playerCount: s.players.length,
      maxPlayers: s.config.maxPlayers,
    };
  }

  private rateLimitJoin(deviceId: string) {
    const now = Date.now();
    const list = (this.joinAttempts.get(deviceId) ?? []).filter((t) => now - t < 60_000);
    list.push(now);
    this.joinAttempts.set(deviceId, list);
    if (list.length > config.joinAttemptsPerMinute) throw new GameError('TOO_MANY_ATTEMPTS', HttpStatus.TOO_MANY_REQUESTS);
  }

  async join(gameId: string, deviceId: string, name: string, isBot = false, botColor?: string) {
    if (!isBot) this.rateLimitJoin(deviceId);
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (game.hostDeviceId === deviceId) throw new GameError('HOST_CANNOT_JOIN');
    if (!isBot && (game.state as unknown as GameState).config.hostOnly) throw new GameError('HOST_ONLY_GAME');
    const existing = await this.prisma.gameParticipant.findFirst({ where: { gameId, deviceId, removedAt: null } });
    if (existing) return { playerId: existing.playerId, rejoined: true };
    if (!isBot) await this.closeOtherGames(deviceId, gameId);

    const playerId = `p_${randomBytes(6).toString('hex')}`;
    const dev = await this.prisma.device.findUnique({ where: { id: deviceId }, select: { avatarColor: true, avatarEmoji: true } });
    const color = botColor ?? dev?.avatarColor ?? undefined;
    const emoji = isBot ? BOT_EMOJI[Math.floor(Math.random() * BOT_EMOJI.length)] : dev?.avatarEmoji ?? undefined;
    let res: ActionResult;
    try {
      res = await this.runAction(gameId, { role: 'system' }, { type: 'join', playerId, name, color, emoji }, null, async (tx) => {
        await tx.gameParticipant.create({ data: { gameId, playerId, deviceId, displayName: name.trim().replace(/\s+/g, ' '), isBot } });
      });
    } catch (e) {
      // Same phone tapped Join twice at once: the second insert loses the race — return the first.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const p = await this.prisma.gameParticipant.findFirst({ where: { gameId, deviceId, removedAt: null } });
        if (p) return { playerId: p.playerId, rejoined: true };
        throw new GameError('NAME_TAKEN');
      }
      throw e;
    }
    if (!res.ok) throw new GameError(res.error);
    if (!isBot) await this.prisma.device.update({ where: { id: deviceId }, data: { displayName: name.trim() } }).catch(() => {});
    return { playerId, rejoined: false };
  }

  /**
   * One-phone game: the host adds a player by name. The player gets a stand-in device record (no
   * token anyone holds), so the rest of the game treats them like anyone else; they are kept out of
   * personal stats, like test players.
   */
  async addLocalPlayer(gameId: string, deviceId: string, name: string) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (game.hostDeviceId !== deviceId) throw new GameError('NOT_HOST', HttpStatus.FORBIDDEN);
    const s = game.state as unknown as GameState;
    if (!s.config.hostOnly) throw new GameError('NOT_HOST_ONLY');
    if (s.phase === 'finished') throw new GameError('GAME_FINISHED');
    const clean = name.trim().replace(/\s+/g, ' ');
    if (s.players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) throw new GameError('NAME_TAKEN');
    if (!clean || clean.length > 20) throw new GameError('NAME_INVALID');
    const stand = await this.prisma.device.create({ data: { tokenHash: hashToken(newToken()), displayName: clean } });
    const { playerId } = await this.join(gameId, stand.id, clean, true, BOT_COLORS[s.players.length % BOT_COLORS.length]);
    return { playerId };
  }

  /**
   * Quick rematch (host, after the final scores): a new game with the same players in the same
   * seating order and the same settings, started straight away. Every phone still on the old game
   * is told to move to the new one.
   */
  async rematch(gameId: string, deviceId: string, start = true) {
    const old = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!old) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (old.hostDeviceId !== deviceId) throw new GameError('NOT_HOST', HttpStatus.FORBIDDEN);
    const s = old.state as unknown as GameState;
    if (s.phase !== 'finished') throw new GameError('GAME_NOT_FINISHED');
    const done = this.rematches.get(gameId);
    if (done) return { gameId: done, code: '', hostRecoveryCode: '' };
    const created = await this.create(deviceId, s.categories, s.config.answerSeconds, !!s.config.hostOnly, s.config.targetScore);
    const parts = await this.prisma.gameParticipant.findMany({ where: { gameId, removedAt: null } });
    const byPlayer = new Map(parts.map((p) => [p.playerId, p]));
    for (const pl of s.players) {
      const part = byPlayer.get(pl.id);
      if (part) await this.join(created.gameId, part.deviceId, pl.name, part.isBot, part.isBot ? pl.color : undefined);
    }
    if (start) {
      const r = await this.runAction(created.gameId, { role: 'host' }, { type: 'start', questionIds: [] }, null);
      if (!r.ok) throw new GameError(r.error);
    }
    this.rematches.set(gameId, created.gameId);
    for (const { socket } of await this.realtime.socketsIn(gameId)) socket.emit('game:moved', { gameId: created.gameId });
    return created;
  }

  /**
   * The host hands hosting to a player. That player's phone becomes the host (their seat leaves the
   * scoreboard). `stay`: the old host's phone takes over that seat (points, cards, turn) under the
   * old host's name; otherwise the old host simply leaves. The old recovery code stops working.
   */
  async handOver(gameId: string, deviceId: string, playerId: string, stay: boolean) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game || game.status === 'finished' || game.status === 'abandoned') throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (game.hostDeviceId !== deviceId) throw new GameError('NOT_HOST', HttpStatus.FORBIDDEN);
    const part = await this.prisma.gameParticipant.findFirst({ where: { gameId, playerId, removedAt: null } });
    if (!part || part.isBot || part.deviceId === deviceId) throw new GameError('UNKNOWN_PLAYER');
    const me = await this.prisma.device.findUnique({ where: { id: deviceId }, select: { displayName: true, avatarColor: true, avatarEmoji: true } });
    const action = {
      type: 'hand_over' as const, playerId, stay,
      name: me?.displayName ?? undefined, color: me?.avatarColor ?? undefined, emoji: me?.avatarEmoji ?? undefined,
    };
    const r = await this.runAction(gameId, { role: 'host' }, action, null, async (tx, state) => {
      await tx.game.update({ where: { id: gameId }, data: { hostDeviceId: part.deviceId, hostRecoveryHash: hashToken(randomBytes(9).toString('hex')) } });
      if (stay) {
        const seat = state.players.find((p) => p.id === playerId);
        await tx.gameParticipant.update({ where: { gameId_playerId: { gameId, playerId } }, data: { deviceId, displayName: seat?.name ?? part.displayName } });
      } else {
        await tx.gameParticipant.update({ where: { gameId_playerId: { gameId, playerId } }, data: { removedAt: new Date() } });
      }
      // The two phones' live connections swap roles, so the next update shows each its new screen.
      for (const { socket, id } of await this.realtime.socketsIn(gameId)) {
        if (id.deviceId === part.deviceId) socket.data.ident = { ...id, role: 'host', playerId: null };
        else if (id.deviceId === deviceId) socket.data.ident = { ...id, role: 'player', playerId: stay ? playerId : null };
      }
    });
    if (!r.ok) throw new GameError(r.error);
    this.realtime.clearHostTimer(gameId);
    return { ok: true, stay };
  }

  async recoverHost(gameId: string, deviceId: string, code: string) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game || game.status === 'finished' || game.status === 'abandoned') throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (game.hostRecoveryHash !== hashToken(code.trim().toUpperCase())) throw new GameError('WRONG_RECOVERY_CODE', HttpStatus.FORBIDDEN);
    const isPlayer = await this.prisma.gameParticipant.findFirst({ where: { gameId, deviceId, removedAt: null } });
    if (isPlayer) throw new GameError('HOST_CANNOT_JOIN');
    await this.closeOtherGames(deviceId, gameId);
    await this.prisma.game.update({ where: { id: gameId }, data: { hostDeviceId: deviceId } });
    await this.prisma.gameEvent.create({ data: { gameId, seq: await this.nextSeq(this.prisma, gameId), type: 'host_recovered', actor: 'host', payload: { deviceId } } });
    await this.broadcast(gameId, []);
    return { ok: true };
  }

  /**
   * One game at a time per phone. The games this phone hosts are ended (players see the final
   * screen), and the games it joined are left: removed from the lobby, or, mid-game, the phone
   * simply stops being part of it. `keep` is the game the phone is going to; `only` closes just that
   * one game (the delete button on Home).
   */
  async closeOtherGames(deviceId: string, keep?: string, only?: string) {
    const active = { in: ['lobby', 'playing'] };
    const pick = only ? { gameId: only } : keep ? { gameId: { not: keep } } : {};
    const hosted = await this.prisma.game.findMany({ where: { hostDeviceId: deviceId, status: active, ...(only ? { id: only } : keep ? { id: { not: keep } } : {}) }, select: { id: true } });
    for (const g of hosted) await this.runAction(g.id, { role: 'host' }, { type: 'end_game' }, null).catch(() => {});
    const joined = await this.prisma.gameParticipant.findMany({
      where: { deviceId, removedAt: null, ...pick, game: { status: active } },
      select: { gameId: true, playerId: true, game: { select: { status: true } } },
    });
    for (const j of joined) {
      if (j.game.status === 'lobby') await this.runAction(j.gameId, { role: 'player', playerId: j.playerId }, { type: 'leave' }, null).catch(() => {});
      await this.prisma.gameParticipant.updateMany({ where: { gameId: j.gameId, playerId: j.playerId, removedAt: null }, data: { removedAt: new Date() } });
    }
  }

  /**
   * "Delete my data" (store rules): ends or leaves this phone's open games, removes its stats and
   * chat messages, replaces its name with "Player" in every game it was in, clears its profile and
   * makes its sign-in token useless. The empty record stays only so other players' games still add up.
   */
  async deleteDeviceData(deviceId: string) {
    // Signed in: the account (email, gender, phone) is deleted too; its other phones become guests.
    const dev = await this.prisma.device.findUnique({ where: { id: deviceId }, select: { accountId: true } });
    if (dev?.accountId) {
      const acc = await this.prisma.account.findUnique({ where: { id: dev.accountId }, select: { email: true } });
      await this.prisma.device.updateMany({ where: { accountId: dev.accountId }, data: { accountId: null } });
      await this.prisma.account.delete({ where: { id: dev.accountId } });
      if (acc) await this.prisma.emailCode.deleteMany({ where: { email: acc.email } });
    }
    await this.prisma.photo.deleteMany({ where: { deviceId } });
    await this.closeOtherGames(deviceId);
    await this.prisma.gameMessage.updateMany({ where: { deviceId }, data: { text: '', name: 'Player', deletedAt: new Date() } });
    await this.prisma.gameResult.deleteMany({ where: { deviceId } });
    const parts = await this.prisma.gameParticipant.findMany({ where: { deviceId }, select: { gameId: true, playerId: true } });
    for (const p of parts) {
      await this.prisma.gameParticipant.update({ where: { gameId_playerId: { gameId: p.gameId, playerId: p.playerId } }, data: { displayName: 'Player' } });
      const g = await this.prisma.game.findUnique({ where: { id: p.gameId }, select: { state: true } });
      const s = g?.state as unknown as GameState | undefined;
      const pl = s?.players.find((x) => x.id === p.playerId);
      if (s && pl) {
        pl.name = 'Player'; delete pl.emoji;
        await this.prisma.game.update({ where: { id: p.gameId }, data: { state: s as unknown as Prisma.InputJsonValue } });
      }
    }
    await this.prisma.device.update({
      where: { id: deviceId },
      data: { displayName: null, avatarColor: null, avatarEmoji: null, locale: null, tokenHash: hashToken(newToken()) },
    });
  }

  /**
   * Public rooms waiting for players, newest first: their host is connected, there is room left,
   * and something happened in the last 30 minutes (old, forgotten lobbies are not shown).
   */
  async publicRooms() {
    const games = await this.prisma.game.findMany({
      where: { isPublic: true, status: 'lobby', updatedAt: { gt: new Date(Date.now() - 30 * 60_000) } },
      orderBy: { updatedAt: 'desc' },
      take: 40,
      select: { id: true, code: true, state: true, categories: true, host: { select: { displayName: true, avatarColor: true, avatarEmoji: true } } },
    });
    const rooms = await Promise.all(games.map(async (g) => {
      const s = g.state as unknown as GameState;
      const { hostOnline } = await this.realtime.presence(g.id);
      return {
        gameId: g.id, code: g.code,
        hostName: g.host.displayName?.trim() || 'Host', hostColor: g.host.avatarColor, hostEmoji: g.host.avatarEmoji,
        players: s.players.length, maxPlayers: s.config.maxPlayers, categories: g.categories.slice(0, 6), targetScore: s.config.targetScore,
        hostOnline,
      };
    }));
    return rooms.filter((r) => r.hostOnline && r.players < r.maxPlayers).slice(0, 20).map(({ hostOnline: _h, ...r }) => r);
  }

  /** The host makes a waiting room public or private. */
  async setVisibility(gameId: string, deviceId: string, isPublic: boolean) {
    const g = await this.prisma.game.findUnique({ where: { id: gameId }, select: { hostDeviceId: true, state: true } });
    if (!g) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (g.hostDeviceId !== deviceId) throw new GameError('NOT_HOST', HttpStatus.FORBIDDEN);
    if ((g.state as unknown as GameState).config.hostOnly) throw new GameError('INVALID_INPUT');
    await this.prisma.game.update({ where: { id: gameId }, data: { isPublic } });
    await this.broadcast(gameId, []);
    return { isPublic };
  }

  /** Who is this device in this game? */
  async actorFor(gameId: string, deviceId: string): Promise<{ actor: Actor; viewer: Viewer }> {
    const game = await this.prisma.game.findUnique({ where: { id: gameId }, select: { hostDeviceId: true } });
    if (!game) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (game.hostDeviceId === deviceId) return { actor: { role: 'host' }, viewer: { role: 'host' } };
    const p = await this.prisma.gameParticipant.findFirst({ where: { gameId, deviceId, removedAt: null } });
    if (!p) throw new GameError('NOT_IN_GAME', HttpStatus.FORBIDDEN);
    return { actor: { role: 'player', playerId: p.playerId }, viewer: { role: 'player', playerId: p.playerId } };
  }

  async view(gameId: string, viewer: Viewer) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.render(game.id, game.code, game.version, game.state as unknown as GameState, viewer, game.isPublic);
  }

  private async render(gameId: string, code: string, version: number, s: GameState, viewer: Viewer, isPublicRow?: boolean) {
    const ids = [...new Set(s.rounds.map((r) => r.questionId))];
    // The host, between questions, also sees the questions still to come (to choose the next one).
    if (viewer.role === 'host' && s.phase === 'results') ids.push(...s.queue);
    const questions = await this.content.load([...new Set(ids)]);
    const presence = await this.realtime.presence(gameId);
    const isPublic = s.phase === 'lobby'
      ? isPublicRow ?? !!(await this.prisma.game.findUnique({ where: { id: gameId }, select: { isPublic: true } }))?.isPublic
      : false;
    return { gameId, code, version, ...buildView(s, questions, viewer), ...presence, isPublic, practice: this.practice.has(gameId), serverNow: Date.now() };
  }

  // ───────────── the one door every game action goes through

  async runAction(
    gameId: string,
    actor: Actor,
    action: Action,
    clientActionId: string | null,
    extra?: (tx: Tx, state: GameState) => Promise<void>,
  ): Promise<ActionResult> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ state: GameState; version: number; status: string; code: string; host_device_id: string; is_public: boolean }[]>`
        SELECT state, version, status, code, host_device_id, is_public FROM games WHERE id = ${gameId} FOR UPDATE`;
      if (!rows.length) return { result: { ok: false, error: 'GAME_NOT_FOUND' } as ActionResult, events: [] as GameEvent[] };
      const row = rows[0];

      if (clientActionId) {
        const seen = await tx.gameAction.findUnique({ where: { gameId_clientActionId: { gameId, clientActionId } } });
        if (seen) return { result: seen.result as unknown as ActionResult, events: [], duplicate: true };
      }

      let act = action;
      if (action.type === 'start') {
        const prepared = await this.prepareQuestions(tx, gameId, row.state);
        if (!prepared.ok) return { result: prepared as ActionResult, events: [] };
        // The seed decides which player starts each question (random, fair; see starterFor).
        act = { type: 'start', questionIds: prepared.ids, seed: Math.floor(Math.random() * 2 ** 31) };
      }

      const r = apply(row.state, actor, act, Date.now());
      let result: ActionResult;
      let events: GameEvent[] = [];
      let saved: GameRow | undefined;
      if (!r.ok) {
        result = { ok: false, error: r.error };
      } else {
        const version = row.version + 1;
        const status = r.state.phase === 'lobby' ? 'lobby' : r.state.phase === 'finished' ? 'finished' : 'playing';
        await tx.game.update({
          where: { id: gameId },
          data: {
            state: r.state as unknown as Prisma.InputJsonValue,
            version,
            status,
            categories: r.state.categories,
            finishedAt: status === 'finished' ? new Date() : undefined,
          },
        });
        let seq = await this.nextSeq(tx, gameId);
        const actorLabel = actor.role === 'player' ? `player:${actor.playerId}` : actor.role;
        if (r.events.length) {
          await tx.gameEvent.createMany({
            data: r.events.map((e) => ({ gameId, seq: seq++, type: e.type, actor: actorLabel, payload: e as unknown as Prisma.InputJsonValue })),
          });
        }
        if (action.type === 'remove_player' || action.type === 'leave') {
          const pid = action.type === 'leave' && actor.role === 'player' ? actor.playerId : (action as { playerId: string }).playerId;
          await tx.gameParticipant.updateMany({ where: { gameId, playerId: pid, removedAt: null }, data: { removedAt: new Date() } });
        }
        if (extra) await extra(tx, r.state);
        if (status === 'finished' && row.status !== 'finished') await this.writeResults(tx, gameId, r.state);
        result = { ok: true, version };
        events = r.events;
        // What was just written, so the broadcast does not read the whole game back. When `extra`
        // ran it may have changed other columns (hand-over changes the host), so read it then.
        if (!extra) saved = { id: gameId, code: row.code, version, state: r.state, hostDeviceId: row.host_device_id, isPublic: row.is_public };
      }
      if (clientActionId) {
        await tx.gameAction.create({ data: { gameId, clientActionId, result: result as unknown as Prisma.InputJsonValue } });
      }
      return { result, events, saved };
    });

    if (outcome.result.ok && !('duplicate' in outcome && outcome.duplicate)) {
      await this.broadcast(gameId, outcome.events, 'saved' in outcome ? outcome.saved : undefined);
      if (this.practice.has(gameId)) this.autopilot(gameId);
    }
    return outcome.result;
  }

  private async nextSeq(tx: Tx | PrismaService, gameId: string) {
    const last = await tx.gameEvent.aggregate({ where: { gameId }, _max: { seq: true } });
    return (last._max.seq ?? 0) + 1;
  }

  /** Brief §9B: read categories, find ready questions, select, no duplicates, random order, store. */
  private async prepareQuestions(tx: Tx, gameId: string, s: GameState): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
    if (!s.categories.length) return { ok: false, error: 'NO_CATEGORIES' };
    const pool = await tx.question.findMany({
      where: { categoryId: { in: s.categories }, status: 'active', verification: 'verified' },
      select: { id: true, categoryId: true },
    });
    const rng = () => randomInt(0, 2 ** 31) / 2 ** 31;
    // Rotate through the host's categories in order, random inside each, unplayed questions first.
    const ids = selectQuestions(pool, s.categories, config.questionsPerGame, rng, await this.playedBefore(tx, gameId));
    if (ids.length < s.config.minQuestions) return { ok: false, error: 'NOT_ENOUGH_QUESTIONS' };
    await tx.gameQuestion.deleteMany({ where: { gameId } });
    await tx.gameQuestion.createMany({ data: ids.map((questionId, position) => ({ gameId, position, questionId })) });
    return { ok: true, ids };
  }

  /** Questions the host of this game already played in their earlier games (id → when). */
  private async playedBefore(tx: Tx, gameId: string): Promise<Record<string, number>> {
    const game = await tx.game.findUnique({ where: { id: gameId }, select: { hostDeviceId: true } });
    if (!game) return {};
    // Only the ids of the played questions are read, not each earlier game's whole state.
    const earlier = await tx.$queryRaw<{ ids: string[] | null; created_at: Date }[]>`
      SELECT jsonb_path_query_array(state, '$.rounds[*].questionId') AS ids, created_at
      FROM games WHERE host_device_id = ${game.hostDeviceId} AND id <> ${gameId}
      ORDER BY created_at DESC LIMIT 60`;
    const out: Record<string, number> = {};
    for (const g of earlier) {
      const at = new Date(g.created_at).getTime();
      for (const id of g.ids ?? []) out[id] = Math.max(out[id] ?? 0, at);
    }
    return out;
  }

  private async writeResults(tx: Tx, gameId: string, s: GameState) {
    if (!s.rounds.length) return; // ended before any question: not a played game
    const summary = finalSummary(s);
    const parts = await tx.gameParticipant.findMany({ where: { gameId, removedAt: null } });
    const byPlayer = new Map(parts.map((p) => [p.playerId, p]));
    const rows = summary.players
      .map((p) => ({ p, part: byPlayer.get(p.id) }))
      .filter((x) => x.part && !x.part.isBot)
      .map(({ p, part }) => ({
        gameId,
        deviceId: part!.deviceId,
        playerId: p.id,
        finalRank: p.position,
        finalScore: p.score,
        won: p.won,
        answersClaimed: p.answersClaimed,
        pointsGained: p.pointsGained,
        pointsLost: p.pointsLost,
        cardsUsed: p.cardsUsed,
      }));
    if (rows.length) await tx.gameResult.createMany({ data: rows, skipDuplicates: true });
  }

  // ───────────── live updates

  async broadcast(gameId: string, events: GameEvent[], saved?: GameRow) {
    const game = saved ?? await this.prisma.game.findUnique({
      where: { id: gameId }, select: { id: true, code: true, version: true, state: true, hostDeviceId: true, isPublic: true },
    });
    if (!game) return;
    const s = game.state as unknown as GameState;
    this.scheduleTimer(gameId, s);
    const sockets = await this.realtime.socketsIn(gameId);
    const hostView = await this.render(game.id, game.code, game.version, s, { role: 'host' }, game.isPublic);
    for (const { socket, id } of sockets) {
      const isHost = id.role === 'host' && id.deviceId === game.hostDeviceId;
      const view = isHost
        ? hostView
        : id.playerId
          ? await this.render(game.id, game.code, game.version, s, { role: 'player', playerId: id.playerId }, game.isPublic)
          : null;
      if (view) socket.emit('game:state', { version: game.version, view, events });
    }
  }

  // ───────────── countdowns: when one runs out, the server tells the engine

  private scheduleTimer(gameId: string, s: GameState) {
    const old = this.alarms.get(gameId);
    if (old) clearTimeout(old);
    this.alarms.delete(gameId);
    const deadline = s.timer?.deadline;
    if (!deadline || s.phase === 'finished') return;
    const serial = s.turnSerial;
    const wait = Math.max(0, deadline - Date.now()) + 50;
    this.alarms.set(gameId, setTimeout(async () => {
      this.alarms.delete(gameId);
      // Nobody is connected (everyone left, or a practice game whose player closed the app): stop the
      // clock instead of timing out turn after turn forever. Each timeout rewrites the whole game, so an
      // abandoned game used to grow without end. The next connection broadcasts, which re-arms this
      // timer, and the game carries on from here.
      if (!(await this.realtime.socketsIn(gameId)).length) return;
      this.runAction(gameId, { role: 'system' }, { type: 'timeout', turnSerial: serial }, null).catch((e) => this.log.warn(`timer: ${String(e)}`));
    }, wait));
  }

  // ───────────── host presence → auto pause

  async onHostPresence(gameId: string, online: boolean) {
    if (online) { this.realtime.clearHostTimer(gameId); return; }
    this.realtime.setHostTimer(gameId, config.hostGraceMs, async () => {
      const p = await this.realtime.presence(gameId);
      if (p.hostOnline) return;
      const game = await this.prisma.game.findUnique({ where: { id: gameId }, select: { status: true } });
      if (game?.status !== 'playing') return;
      const r = await this.runAction(gameId, { role: 'system' }, { type: 'pause' }, null);
      if (r.ok) this.log.log(`Game ${gameId} paused: host offline`);
    });
  }

  // ───────────── stats

  async stats(deviceId: string) {
    // Signed in: every phone linked to the account counts.
    const d = await this.prisma.device.findUnique({ where: { id: deviceId }, select: { accountId: true } });
    const ids = d?.accountId ? (await this.prisma.device.findMany({ where: { accountId: d.accountId }, select: { id: true } })).map((x) => x.id) : [deviceId];
    const rows = await this.prisma.gameResult.findMany({ where: { deviceId: { in: ids } }, orderBy: { at: 'desc' } });
    const played = rows.length;
    const won = rows.filter((r) => r.won).length;
    return {
      gamesPlayed: played,
      gamesWon: won,
      winRate: played ? Math.round((won / played) * 100) : 0,
      highestScore: played ? Math.max(...rows.map((r) => r.finalScore)) : 0,
      averageScore: played ? Math.round(rows.reduce((n, r) => n + r.finalScore, 0) / played) : 0,
      recent: rows.slice(0, 20).map((r) => ({ gameId: r.gameId, at: r.at, score: r.finalScore, rank: r.finalRank, won: r.won })),
    };
  }

  async results(gameId: string, viewer: Viewer) {
    const v = await this.view(gameId, viewer);
    if (v.phase !== 'finished') throw new GameError('GAME_NOT_FINISHED');
    return v;
  }

  // ───────────── dev tools: practise as a player (one phone, automatic host and test players)

  async startPractice(deviceId: string) {
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    const hostDevice = await this.prisma.device.create({ data: { tokenHash: hashToken(newToken()), displayName: 'Practice host' } });
    const ready = await this.prisma.question.groupBy({ by: ['categoryId'], where: { status: 'active', verification: 'verified' } });
    const { gameId } = await this.create(hostDevice.id, ready.map((r) => r.categoryId));
    this.practice.set(gameId, { playerDeviceId: deviceId });
    await this.addBots(gameId, 4);
    await this.join(gameId, deviceId, device?.displayName?.trim() || 'Player');
    const r = await this.runAction(gameId, { role: 'host' }, { type: 'start', questionIds: [] }, null);
    if (!r.ok) { this.practice.delete(gameId); throw new GameError(r.error); }
    return { gameId };
  }

  /** In a practice game the phone's owner may also act as the host (to rule on their own answers). */
  async practiceHostAct(gameId: string, deviceId: string, action: Action) {
    const p = this.practice.get(gameId);
    if (!p || p.playerDeviceId !== deviceId) throw new GameError('NOT_HOST');
    return this.runAction(gameId, { role: 'host' }, action, null);
  }

  /** Plays the test players' turns and moves between questions, at a friendly pace. */
  private autopilot(gameId: string) {
    const entry = this.practice.get(gameId);
    if (!entry) return;
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = setTimeout(async () => {
      try {
        const game = await this.prisma.game.findUnique({ where: { id: gameId } });
        if (!game) return;
        const s = game.state as unknown as GameState;
        if (s.phase === 'finished') { this.practice.delete(gameId); return; }
        if (s.paused) return;
        if (s.phase === 'results') {
          entry.timer = setTimeout(() => this.runAction(gameId, { role: 'host' }, { type: 'next_question' }, null).catch(() => {}), 3500);
          return;
        }
        const round = s.rounds[s.rounds.length - 1];
        const turn = round?.turn;
        if (!turn) return;
        const bot = await this.prisma.gameParticipant.findFirst({ where: { gameId, playerId: turn.playerId, isBot: true } });
        if (!bot) return; // the human's turn: they act themselves
        if (turn.awaitingStreakDecision) {
          await this.runAction(gameId, { role: 'host' }, { type: 'end_turn', turnSerial: s.turnSerial }, null);
          return;
        }
        const open = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((r) => !round.claimed[String(r)]);
        const positive = open.filter((r) => r <= 10);
        const roll = Math.random();
        const action: Action = roll < 0.3 || !open.length
          ? { type: 'reject', reason: 'incorrect', turnSerial: s.turnSerial }
          : { type: 'confirm', rank: roll < 0.9 && positive.length ? positive[Math.floor(Math.random() * positive.length)] : open[Math.floor(Math.random() * open.length)], turnSerial: s.turnSerial };
        await this.runAction(gameId, { role: 'host' }, action, null);
      } catch (e) {
        this.log.warn(`practice autopilot: ${String(e)}`);
      }
    }, 1800);
  }

  // ───────────── dev tools: bot players

  async addBots(gameId: string, count: number) {
    const names = ['Lina', 'Omar', 'Sara', 'Yazan', 'Noor', 'Khaled', 'Dana', 'Fadi', 'Rami', 'Hala', 'Zaid', 'Maya', 'Tariq', 'Rana', 'Sami'];
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if ((game.state as unknown as GameState).phase !== 'lobby') throw new GameError('WRONG_PHASE');
    const taken = new Set((game.state as unknown as GameState).players.map((p) => p.name.toLowerCase()));
    const added: { playerId: string; name: string; token: string }[] = [];
    for (const n of shuffle(names, Math.random)) {
      if (added.length >= count) break;
      if (taken.has(n.toLowerCase())) continue;
      const token = newToken();
      const device = await this.prisma.device.create({ data: { tokenHash: hashToken(token), displayName: `${n} (bot)` } });
      try {
        const { playerId } = await this.join(gameId, device.id, n, true, BOT_COLORS[added.length % BOT_COLORS.length]);
        added.push({ playerId, name: n, token });
      } catch (e) {
        if (e instanceof GameError) break;
        throw e;
      }
    }
    return { added };
  }

  async botAct(gameId: string, playerId: string, action: Action) {
    const p = await this.prisma.gameParticipant.findFirst({ where: { gameId, playerId, isBot: true, removedAt: null } });
    if (!p) throw new GameError('NOT_A_BOT');
    return this.runAction(gameId, { role: 'player', playerId }, action, null);
  }
}
