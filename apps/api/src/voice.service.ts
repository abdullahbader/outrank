import { HttpStatus, Injectable } from '@nestjs/common';
import { AccessToken, RoomServiceClient, TrackSource, TrackType } from 'livekit-server-sdk';
import type { GameState } from '@outrank/shared';
import { GameError } from './auth';
import { PrismaService } from './prisma.service';

/**
 * Voice chat for games where everyone plays on their own phone (players can be in different places).
 * LiveKit carries the audio; this service only hands out short-lived "tickets" (tokens) that let a
 * person into their own game's voice room, and lets the host mute someone. Nothing is recorded.
 */
const lk = {
  url: process.env.LIVEKIT_URL ?? '',
  key: process.env.LIVEKIT_API_KEY ?? '',
  secret: process.env.LIVEKIT_API_SECRET ?? '',
};

export const voiceEnabled = () => !!(lk.url && lk.key && lk.secret);
const roomName = (gameId: string) => `game-${gameId}`;

@Injectable()
export class VoiceService {
  constructor(private readonly prisma: PrismaService) {}

  /** A ticket for this person to join the game's voice room: microphone only, valid for 4 hours. */
  async ticket(gameId: string, deviceId: string) {
    if (!voiceEnabled()) throw new GameError('VOICE_OFF', HttpStatus.SERVICE_UNAVAILABLE);
    const game = await this.prisma.game.findUnique({ where: { id: gameId }, select: { hostDeviceId: true, state: true, host: { select: { displayName: true } } } });
    if (!game) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    const s = game.state as unknown as GameState;
    if (s.config.hostOnly) throw new GameError('VOICE_OFF'); // one phone: everyone is in the same room
    if (s.phase === 'finished') throw new GameError('WRONG_PHASE');

    let identity: string;
    let name: string;
    if (game.hostDeviceId === deviceId) {
      identity = 'host';
      name = game.host.displayName ?? 'Host';
    } else {
      const p = await this.prisma.gameParticipant.findFirst({ where: { gameId, deviceId, removedAt: null } });
      if (!p) throw new GameError('NOT_IN_GAME', HttpStatus.FORBIDDEN);
      identity = p.playerId;
      name = p.displayName;
    }
    const at = new AccessToken(lk.key, lk.secret, { identity, name, ttl: '4h' });
    at.addGrant({ roomJoin: true, room: roomName(gameId), canPublish: true, canSubscribe: true, canPublishData: false, canPublishSources: [TrackSource.MICROPHONE] });
    return { url: lk.url, token: await at.toJwt(), identity };
  }

  /** Host only: mute one person's microphone (they can unmute themselves again). */
  async mute(gameId: string, deviceId: string, identity: string) {
    if (!voiceEnabled()) throw new GameError('VOICE_OFF', HttpStatus.SERVICE_UNAVAILABLE);
    const game = await this.prisma.game.findUnique({ where: { id: gameId }, select: { hostDeviceId: true } });
    if (!game) throw new GameError('GAME_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (game.hostDeviceId !== deviceId) throw new GameError('NOT_HOST', HttpStatus.FORBIDDEN);
    const rooms = new RoomServiceClient(lk.url.replace(/^ws/, 'http'), lk.key, lk.secret);
    const who = await rooms.getParticipant(roomName(gameId), identity).catch(() => null);
    const track = who?.tracks.find((tr) => tr.type === TrackType.AUDIO);
    if (track) await rooms.mutePublishedTrack(roomName(gameId), identity, track.sid, true);
    return { ok: true };
  }
}
