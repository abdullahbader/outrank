import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards, Headers } from '@nestjs/common';
import type { ZodSchema } from 'zod';
import { CurrentDevice, DeviceGuard, GameError, hashToken, newToken, type AuthedDevice } from './auth';
import { config } from './config';
import { ContentService } from './content.service';
import { GamesService } from './games.service';
import { PrismaService } from './prisma.service';
import { VoiceService, voiceEnabled } from './voice.service';
import { actionSchema, botsBody, createGameBody, deviceBody, handOverBody, joinBody, recoverBody, visibilityBody, voiceMuteBody } from './schemas';

function parse<T>(schema: ZodSchema<T>, body: unknown): T {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw new GameError('INVALID_INPUT');
  return r.data;
}

@Controller()
export class HttpController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly games: GamesService,
    private readonly content: ContentService,
    private readonly voice: VoiceService,
  ) {}

  @Get('health')
  health() { return { ok: true, devTools: config.devTools }; }

  /** Settings the apps read at start: support contacts (shown only when set). */
  @Get('app-config')
  appConfig() {
    const host = process.env.WEB_HOST;
    return {
      support: { whatsapp: process.env.SUPPORT_WHATSAPP || null, email: process.env.SUPPORT_EMAIL || null },
      // The web version. Render fills WEB_HOST in from the static site when there is one.
      webUrl: host ? (host.startsWith('http') ? host : `https://${host}`) : null,
      // The TV page lives on this server (see tv.controller.ts).
      tvPath: '/tv',
      // Voice chat (LiveKit) is available when the server has its keys.
      voice: voiceEnabled(),
    };
  }

  // ── devices (guest identity)

  @Post('devices')
  async createDevice(@Body() body: unknown, @Headers('x-app-version') ver?: string, @Headers('x-app-platform') os?: string) {
    const b = parse(deviceBody, body);
    const token = newToken();
    const d = await this.prisma.device.create({ data: {
      tokenHash: hashToken(token), displayName: b.displayName, avatarColor: b.avatarColor, avatarEmoji: b.avatarEmoji, locale: b.locale,
      appVersion: ver?.slice(0, 20) || null, platform: os?.slice(0, 20) || null,
    } });
    return { deviceId: d.id, token };
  }

  @Patch('devices/me')
  @UseGuards(DeviceGuard)
  async updateDevice(@CurrentDevice() dev: AuthedDevice, @Body() body: unknown) {
    const b = parse(deviceBody, body);
    const d = await this.prisma.device.update({ where: { id: dev.id }, data: b });
    // Signed in: keep the account (and its other phones) in step.
    if (d.accountId && (b.displayName || b.avatarColor || b.avatarEmoji)) {
      const sync = { ...(b.displayName ? { name: b.displayName } : {}), ...(b.avatarColor ? { avatarColor: b.avatarColor } : {}), ...(b.avatarEmoji ? { avatarEmoji: b.avatarEmoji } : {}) };
      await this.prisma.account.update({ where: { id: d.accountId }, data: sync });
      await this.prisma.device.updateMany({ where: { accountId: d.accountId, id: { not: d.id } }, data: { ...(b.displayName ? { displayName: b.displayName } : {}), ...(b.avatarColor ? { avatarColor: b.avatarColor } : {}), ...(b.avatarEmoji ? { avatarEmoji: b.avatarEmoji } : {}) } });
    }
    return { deviceId: d.id, displayName: d.displayName, avatarColor: d.avatarColor, avatarEmoji: d.avatarEmoji, locale: d.locale };
  }

  @Get('devices/me')
  @UseGuards(DeviceGuard)
  async me(@CurrentDevice() dev: AuthedDevice) {
    const d = await this.prisma.device.findUniqueOrThrow({ where: { id: dev.id } });
    return { deviceId: d.id, displayName: d.displayName, avatarColor: d.avatarColor, avatarEmoji: d.avatarEmoji, locale: d.locale, signedIn: !!d.accountId };
  }

  /** Deletes this phone's data (name, picture, stats, chat messages). The app then starts fresh. */
  @Delete('devices/me')
  @UseGuards(DeviceGuard)
  async deleteMe(@CurrentDevice() dev: AuthedDevice) {
    await this.games.deleteDeviceData(dev.id);
    return { ok: true };
  }

  @Get('devices/me/stats')
  @UseGuards(DeviceGuard)
  stats(@CurrentDevice() dev: AuthedDevice) { return this.games.stats(dev.id); }

  /** Games this phone is in right now (to come back after closing the app). */
  @Get('devices/me/active-games')
  @UseGuards(DeviceGuard)
  async active(@CurrentDevice() dev: AuthedDevice) {
    const hosted = await this.prisma.game.findMany({ where: { hostDeviceId: dev.id, status: { in: ['lobby', 'playing'] } }, select: { id: true, code: true, status: true, updatedAt: true } });
    const joined = await this.prisma.gameParticipant.findMany({
      where: { deviceId: dev.id, removedAt: null, game: { status: { in: ['lobby', 'playing'] } } },
      select: { game: { select: { id: true, code: true, status: true, updatedAt: true } } },
    });
    const all = [
      ...hosted.map((g) => ({ gameId: g.id, code: g.code, status: g.status, role: 'host' as const, at: g.updatedAt.getTime() })),
      ...joined.map((j) => ({ gameId: j.game.id, code: j.game.code, status: j.game.status, role: 'player' as const, at: j.game.updatedAt.getTime() })),
    ].sort((a, b) => b.at - a.at);
    // One game at a time: older games left over from before this rule are closed now.
    if (all.length > 1) await this.games.closeOtherGames(dev.id, all[0].gameId);
    return all.slice(0, 1).map(({ at: _at, ...g }) => g);
  }

  /** Home's delete button: end a game this phone hosts, or leave one it joined. */
  @Delete('devices/me/games/:id')
  @UseGuards(DeviceGuard)
  async closeGame(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string) {
    await this.games.closeOtherGames(dev.id, undefined, id);
    return { ok: true };
  }

  /** Starting a one-phone game: leave every online game first (one game at a time). */
  @Delete('devices/me/games')
  @UseGuards(DeviceGuard)
  async closeAllGames(@CurrentDevice() dev: AuthedDevice) {
    await this.games.closeOtherGames(dev.id);
    return { ok: true };
  }

  /** Public rooms anyone can join (Home's "Public rooms" list). */
  @Get('games/public')
  publicRooms() { return this.games.publicRooms(); }

  @Patch('games/:id/visibility')
  @UseGuards(DeviceGuard)
  visibility(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    return this.games.setVisibility(id, dev.id, parse(visibilityBody, body).isPublic);
  }

  // ── content

  @Get('categories')
  categories() { return this.content.categoriesWithCounts(); }

  // ── games

  @Post('games')
  @UseGuards(DeviceGuard)
  create(@CurrentDevice() dev: AuthedDevice, @Body() body: unknown) {
    const b = parse(createGameBody, body);
    return this.games.create(dev.id, b.categories ?? [], b.answerSeconds, !!b.hostOnly, b.targetScore, !!b.isPublic);
  }

  /** One-phone game: the host adds a player by name (that player has no phone of their own). */
  @Post('games/:id/players')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  addPlayer(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    return this.games.addLocalPlayer(id, dev.id, parse(joinBody, body).name);
  }

  @Get('games/by-code/:code')
  @UseGuards(DeviceGuard)
  byCode(@Param('code') code: string) { return this.games.byCode(code); }

  @Post('games/:id/join')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  join(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    return this.games.join(id, dev.id, parse(joinBody, body).name);
  }

  @Post('games/:id/rematch')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  rematch(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    // { start: false }: the new game waits in the lobby so the host can add or remove players first.
    const start = !(body && typeof body === 'object' && (body as { start?: unknown }).start === false);
    return this.games.rematch(id, dev.id, start);
  }

  @Post('games/:id/host/recover')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  recover(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    return this.games.recoverHost(id, dev.id, parse(recoverBody, body).recoveryCode);
  }

  /** The host hands hosting to a player; then either takes that player's seat or leaves. */
  @Post('games/:id/host/hand-over')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  handOver(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    const b = parse(handOverBody, body);
    return this.games.handOver(id, dev.id, b.playerId, b.stay);
  }

  @Get('games/:id/state')
  @UseGuards(DeviceGuard)
  async state(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string) {
    const { viewer } = await this.games.actorFor(id, dev.id);
    return this.games.view(id, viewer);
  }

  /** A ticket to join this game's voice room (games where everyone plays on their own phone). */
  @Post('games/:id/voice')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  voiceTicket(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string) {
    return this.voice.ticket(id, dev.id);
  }

  /** Host only: mute someone in the voice room. */
  @Post('games/:id/voice/mute')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  voiceMute(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    return this.voice.mute(id, dev.id, parse(voiceMuteBody, body).identity);
  }

  @Get('games/:id/results')
  @UseGuards(DeviceGuard)
  async results(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string) {
    const { viewer } = await this.games.actorFor(id, dev.id);
    return this.games.results(id, viewer);
  }

  // ── dev tools (refused in production)

  @Post('dev/games/:id/bots')
  @UseGuards(DeviceGuard)
  async bots(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    this.devOnly();
    const { actor } = await this.games.actorFor(id, dev.id);
    if (actor.role !== 'host') throw new GameError('NOT_HOST');
    return this.games.addBots(id, parse(botsBody, body).count);
  }

  /** Practise as a player: a game with an automatic host and test players. */
  @Post('dev/practice')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  practice(@CurrentDevice() dev: AuthedDevice) {
    this.devOnly();
    return this.games.startPractice(dev.id);
  }

  @Post('dev/games/:id/host-act')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  practiceHost(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Body() body: unknown) {
    this.devOnly();
    return this.games.practiceHostAct(id, dev.id, parse(actionSchema, body) as never);
  }

  @Post('dev/games/:id/bots/:playerId/act')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  async botAct(@CurrentDevice() dev: AuthedDevice, @Param('id') id: string, @Param('playerId') playerId: string, @Body() body: unknown) {
    this.devOnly();
    const { actor } = await this.games.actorFor(id, dev.id);
    if (actor.role !== 'host') throw new GameError('NOT_HOST');
    return this.games.botAct(id, playerId, parse(actionSchema, body) as never);
  }

  private devOnly() {
    if (!config.devTools || config.production) throw new GameError('NOT_AVAILABLE', 404);
  }
}
