import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Patch, Post, Put, Res, UseGuards } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';
import { z, type ZodSchema } from 'zod';
import { CurrentDevice, DeviceGuard, GameError, type AuthedDevice } from './auth';
import { sendCodeEmail } from './mail';
import { PrismaService } from './prisma.service';

const CODE_MINUTES = 10;
const CODE_GAP_MS = 60_000;        // one new code a minute per email
const CODES_PER_HOUR = 5;          // per email
const MAX_ATTEMPTS = 5;            // wrong tries per code
const PHOTO_MAX_BYTES = 120_000;   // the app sends ~20 KB (256 px JPEG); this leaves room

const email = z.string().trim().toLowerCase().email().max(120);
const gender = z.enum(['male', 'female']);
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{6,20}$/);
const name = z.string().trim().min(1).max(20);
const startBody = z.object({ email, locale: z.enum(['ar', 'en']).optional() });
const verifyBody = z.object({
  email, code: z.string().trim().regex(/^\d{6}$/),
  // used only when this email has no account yet (sign up)
  name: name.optional(), gender: gender.optional(), phone: phone.optional().or(z.literal('')),
});
const accountBody = z.object({ name: name.optional(), gender: gender.optional(), phone: phone.optional().or(z.literal('')) });
const photoBody = z.object({ jpegBase64: z.string().min(100).max(Math.ceil(PHOTO_MAX_BYTES * 1.4)) });

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

function parse<T>(schema: ZodSchema<T>, body: unknown): T {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw new GameError('INVALID_INPUT');
  return r.data;
}

export interface AccountInfo { email: string; name: string; gender: string | null; phone: string | null }

/**
 * Optional accounts (owner's request): sign in with a 6-digit code sent by email — no password.
 * Signing in links this phone to the account, so the profile and stats follow the player to any
 * phone. Guests keep playing without one. Also profile photos (small JPEGs made on the phone).
 */
@Controller()
export class AccountsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('auth/email/start')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  async start(@Body() body: unknown) {
    const b = parse(startBody, body);
    const recent = await this.prisma.emailCode.findMany({ where: { email: b.email, createdAt: { gt: new Date(Date.now() - 3600_000) } }, orderBy: { createdAt: 'desc' } });
    if (recent[0] && Date.now() - recent[0].createdAt.getTime() < CODE_GAP_MS) throw new GameError('CODE_TOO_SOON', HttpStatus.TOO_MANY_REQUESTS);
    if (recent.length >= CODES_PER_HOUR) throw new GameError('CODE_TOO_MANY', HttpStatus.TOO_MANY_REQUESTS);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.emailCode.create({ data: { email: b.email, codeHash: hash(`${b.email}:${code}`), expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) } });
    let how: 'sent' | 'logged';
    try { how = await sendCodeEmail(b.email, code, b.locale ?? 'ar'); }
    catch { throw new GameError('MAIL_FAILED', HttpStatus.SERVICE_UNAVAILABLE); }
    const exists = !!(await this.prisma.account.findUnique({ where: { email: b.email }, select: { id: true } }));
    // Test servers without email: the app shows the code so testing still works.
    return { ok: true, exists, ...(how === 'logged' ? { devCode: code } : {}) };
  }

  @Post('auth/email/verify')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  async verify(@CurrentDevice() dev: AuthedDevice, @Body() body: unknown) {
    const b = parse(verifyBody, body);
    const row = await this.prisma.emailCode.findFirst({ where: { email: b.email }, orderBy: { createdAt: 'desc' } });
    if (!row || row.expiresAt.getTime() < Date.now()) throw new GameError('CODE_EXPIRED');
    if (row.attempts >= MAX_ATTEMPTS) throw new GameError('CODE_TOO_MANY');
    if (row.codeHash !== hash(`${b.email}:${b.code}`)) {
      await this.prisma.emailCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
      throw new GameError('CODE_WRONG');
    }
    await this.prisma.emailCode.deleteMany({ where: { email: b.email } });
    const device = await this.prisma.device.findUniqueOrThrow({ where: { id: dev.id } });
    let account = await this.prisma.account.findUnique({ where: { email: b.email } });
    const created = !account;
    if (!account) {
      const n = b.name || device.displayName;
      if (!n || !b.gender) throw new GameError('ACCOUNT_DETAILS_NEEDED');
      account = await this.prisma.account.create({
        data: { email: b.email, name: n, gender: b.gender, phone: b.phone || null, avatarColor: device.avatarColor, avatarEmoji: device.avatarEmoji },
      });
    }
    // This phone now uses the account's profile.
    await this.prisma.device.update({
      where: { id: dev.id },
      data: { accountId: account.id, displayName: account.name, avatarColor: account.avatarColor ?? device.avatarColor, avatarEmoji: account.avatarEmoji ?? device.avatarEmoji },
    });
    return { ok: true, created, account: info(account), profile: { displayName: account.name, avatarColor: account.avatarColor ?? device.avatarColor, avatarEmoji: account.avatarEmoji ?? device.avatarEmoji } };
  }

  @Get('account')
  @UseGuards(DeviceGuard)
  async get(@CurrentDevice() dev: AuthedDevice) {
    const d = await this.prisma.device.findUniqueOrThrow({ where: { id: dev.id }, include: { account: true } });
    return { account: d.account ? info(d.account) : null };
  }

  @Patch('account')
  @UseGuards(DeviceGuard)
  async update(@CurrentDevice() dev: AuthedDevice, @Body() body: unknown) {
    const b = parse(accountBody, body);
    const d = await this.prisma.device.findUniqueOrThrow({ where: { id: dev.id } });
    if (!d.accountId) throw new GameError('NO_ACCOUNT');
    const a = await this.prisma.account.update({
      where: { id: d.accountId },
      data: { ...(b.name ? { name: b.name } : {}), ...(b.gender ? { gender: b.gender } : {}), ...(b.phone !== undefined ? { phone: b.phone || null } : {}) },
    });
    if (b.name) await this.prisma.device.updateMany({ where: { accountId: a.id }, data: { displayName: b.name } });
    return { account: info(a) };
  }

  /** Sign out: this phone stops using the account (it keeps playing as a guest). */
  @Post('auth/logout')
  @UseGuards(DeviceGuard)
  @HttpCode(200)
  async logout(@CurrentDevice() dev: AuthedDevice) {
    await this.prisma.device.update({ where: { id: dev.id }, data: { accountId: null } });
    return { ok: true };
  }

  // ── profile photos

  /** Upload a profile photo. Returns the avatar value to use: "photo:<id>". */
  @Put('devices/me/photo')
  @UseGuards(DeviceGuard)
  async upload(@CurrentDevice() dev: AuthedDevice, @Body() body: unknown) {
    const b = parse(photoBody, body);
    const data = Buffer.from(b.jpegBase64, 'base64');
    if (data.length > PHOTO_MAX_BYTES || data[0] !== 0xff || data[1] !== 0xd8) throw new GameError('INVALID_INPUT'); // JPEG only
    const d = await this.prisma.device.findUniqueOrThrow({ where: { id: dev.id } });
    const photo = await this.prisma.photo.create({ data: { deviceId: dev.id, data } });
    const avatarEmoji = `photo:${photo.id}`;
    await this.prisma.device.update({ where: { id: dev.id }, data: { avatarEmoji } });
    if (d.accountId) {
      await this.prisma.account.update({ where: { id: d.accountId }, data: { avatarEmoji } });
      await this.prisma.device.updateMany({ where: { accountId: d.accountId }, data: { avatarEmoji } });
    }
    // Older photos of this phone are no longer shown anywhere new.
    await this.prisma.photo.deleteMany({ where: { deviceId: dev.id, id: { not: photo.id }, createdAt: { lt: new Date(Date.now() - 86_400_000) } } });
    return { avatarEmoji };
  }

  @Get('photos/:id')
  @Header('cache-control', 'public, max-age=31536000, immutable')
  async photo(@Param('id') id: string, @Res() res: { status: (n: number) => { end: () => void }; setHeader: (k: string, v: string) => void; end: (b: Buffer) => void }) {
    const p = /^[0-9a-f-]{36}$/.test(id) ? await this.prisma.photo.findUnique({ where: { id } }) : null;
    if (!p) { res.status(404).end(); return; }
    res.setHeader('content-type', 'image/jpeg');
    res.end(Buffer.from(p.data));
  }

  @Delete('devices/me/photo')
  @UseGuards(DeviceGuard)
  async removePhoto(@CurrentDevice() dev: AuthedDevice) {
    await this.prisma.photo.deleteMany({ where: { deviceId: dev.id } });
    // The profile no longer points at the deleted photo (back to initials).
    await this.prisma.device.updateMany({ where: { id: dev.id, avatarEmoji: { startsWith: 'photo:' } }, data: { avatarEmoji: null } });
    const d = await this.prisma.device.findUnique({ where: { id: dev.id }, select: { accountId: true } });
    if (d?.accountId) await this.prisma.account.updateMany({ where: { id: d.accountId, avatarEmoji: { startsWith: 'photo:' } }, data: { avatarEmoji: null } });
    return { ok: true };
  }
}

function info(a: { email: string; name: string; gender: string | null; phone: string | null }): AccountInfo {
  return { email: a.email, name: a.name, gender: a.gender, phone: a.phone };
}
