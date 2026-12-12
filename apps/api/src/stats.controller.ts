import { createHash, timingSafeEqual } from 'node:crypto';
import { Body, Controller, Get, Header, HttpCode, NotFoundException, Post, Req } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/**
 * The owner's private stats page: how many phones have the game, how many play, and which app
 * versions they run. Open /admin/stats in a browser and enter the password set as STATS_KEY on the
 * server. Without STATS_KEY the page does not exist (404).
 *
 * "Phones" means real installs: test players, practice hosts and one-phone stand-ins have no
 * language set, so they are left out.
 */
const PHONE = `d.locale IS NOT NULL`;

const sha = (s: string) => createHash('sha256').update(s).digest();
const misses = new Map<string, { n: number; until: number }>();

function shell(body: string): string {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Outrank · الإحصاءات</title>
<style>
  body { margin: 0; background: #F5FAF6; color: #17301F; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { font-size: 24px; margin: 0 0 4px; color: #237A50; }
  h2 { font-size: 17px; margin: 28px 0 10px; }
  .muted { color: #5B6F62; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
  .tile { background: #fff; border: 1px solid #DCE8DF; border-radius: 14px; padding: 14px; }
  .tile b { display: block; font-size: 28px; color: #237A50; direction: ltr; text-align: right; }
  table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #DCE8DF; border-radius: 14px; overflow: hidden; }
  th, td { padding: 8px 12px; text-align: right; border-bottom: 1px solid #EEF4EF; font-size: 14px; }
  th { background: #EEF6F0; }
  td.n { direction: ltr; text-align: left; font-weight: 700; }
  form { background: #fff; border: 1px solid #DCE8DF; border-radius: 14px; padding: 20px; margin-top: 20px; }
  input { width: 100%; box-sizing: border-box; font-size: 18px; padding: 12px; border: 1px solid #C9D9CE; border-radius: 10px; margin: 10px 0; }
  button { width: 100%; font-size: 17px; padding: 12px; border: 0; border-radius: 10px; background: #237A50; color: #fff; font-weight: 700; }
  .bad { color: #B3261E; font-weight: 700; }
</style>
</head>
<body><main>${body}</main></body>
</html>`;
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tile = (label: string, n: number | bigint, note = '') => `<div class="tile">${esc(label)}<b>${esc(n)}</b>${note ? `<span class="muted">${esc(note)}</span>` : ''}</div>`;

@Controller()
export class StatsController {
  constructor(private readonly prisma: PrismaService) {}

  private enabled(): string {
    const key = process.env.STATS_KEY;
    if (!key || key.length < 8) throw new NotFoundException();
    return key;
  }

  @Get('admin/stats')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  form() {
    this.enabled();
    return shell(this.login());
  }

  private login(error = '') {
    return `<h1>إحصاءات Outrank</h1><p class="muted">صفحة خاصة بصاحب اللعبة.</p>
<form method="post" action="/admin/stats">
  <label>كلمة السر</label>
  <input type="password" name="key" autocomplete="current-password" autofocus>
  ${error ? `<p class="bad">${esc(error)}</p>` : ''}
  <button type="submit">عرض الإحصاءات</button>
</form>`;
  }

  @Post('admin/stats')
  @HttpCode(200)
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async show(@Body() body: { key?: unknown }, @Req() req: { ip?: string }) {
    const key = this.enabled();
    const ip = req.ip ?? '?';
    const m = misses.get(ip);
    if (m && m.n >= 8 && m.until > Date.now()) return shell(this.login('محاولات كثيرة. جرّب بعد ساعة.'));
    const given = typeof body?.key === 'string' ? body.key : '';
    if (!timingSafeEqual(sha(given), sha(key))) {
      const n = m && m.until > Date.now() ? m.n + 1 : 1;
      misses.set(ip, { n, until: Date.now() + 60 * 60_000 });
      return shell(this.login('كلمة السر غير صحيحة.'));
    }
    misses.delete(ip);
    return shell(await this.report());
  }

  private async report(): Promise<string> {
    const q = <T>(sql: string) => this.prisma.$queryRawUnsafe<T[]>(sql);
    const [phones] = await q<Record<string, number>>(`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS new1,
        count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS new7,
        count(*) FILTER (WHERE last_seen_at > now() - interval '1 day')::int AS seen1,
        count(*) FILTER (WHERE last_seen_at > now() - interval '7 days')::int AS seen7,
        count(*) FILTER (WHERE last_seen_at > now() - interval '30 days')::int AS seen30
      FROM devices d WHERE ${PHONE}`);
    // Phones that took part in a started game, as a player or as the host.
    const [played] = await q<{ n: number }>(`
      SELECT count(DISTINCT x.id)::int AS n FROM (
        SELECT p.device_id AS id FROM game_participants p JOIN games g ON g.id = p.game_id WHERE NOT p.is_bot AND g.status <> 'lobby'
        UNION SELECT g.host_device_id FROM games g WHERE g.status <> 'lobby'
      ) x JOIN devices d ON d.id = x.id WHERE ${PHONE}`);
    const realGames = `g.status <> 'lobby' AND EXISTS (SELECT 1 FROM devices d WHERE d.id = g.host_device_id AND ${PHONE})`;
    const [games] = await q<Record<string, number>>(`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE g.created_at > now() - interval '1 day')::int AS d1,
        count(*) FILTER (WHERE g.created_at > now() - interval '7 days')::int AS d7,
        count(*) FILTER (WHERE g.status = 'finished')::int AS finished,
        count(*) FILTER (WHERE (g.state->'config'->>'hostOnly')::boolean IS TRUE)::int AS onephone
      FROM games g WHERE ${realGames}`);
    const [accounts] = await q<{ n: number }>(`SELECT count(*)::int AS n FROM accounts`);
    const days = await q<{ day: string; phones: number; games: number }>(`
      SELECT to_char(day, 'YYYY-MM-DD') AS day,
        (SELECT count(*) FROM devices d WHERE ${PHONE} AND d.created_at::date = day)::int AS phones,
        (SELECT count(*) FROM games g WHERE ${realGames} AND g.created_at::date = day)::int AS games
      FROM generate_series(current_date - 13, current_date, interval '1 day') AS day ORDER BY day DESC`);
    const versions = await q<{ v: string | null; os: string | null; n: number }>(`
      SELECT d.app_version AS v, d.platform AS os, count(*)::int AS n FROM devices d
      WHERE ${PHONE} AND d.last_seen_at > now() - interval '30 days'
      GROUP BY 1, 2 ORDER BY n DESC`);
    const os = (s: string | null) => (s === 'android' ? 'أندرويد' : s === 'ios' ? 'آيفون' : s === 'web' ? 'متصفح' : 'غير معروف');

    return `<h1>إحصاءات Outrank</h1>
<p class="muted">آخر تحديث: ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC · تُحسب الهواتف الحقيقية فقط (بدون اللاعبين التجريبيين).</p>
<h2>الهواتف</h2>
<div class="grid">
  ${tile('هواتف فتحت اللعبة', phones.total, 'منذ نقل قاعدة البيانات في 11 ديسمبر')}
  ${tile('جديدة اليوم', phones.new1)}
  ${tile('جديدة هذا الأسبوع', phones.new7)}
  ${tile('نشطة اليوم', phones.seen1)}
  ${tile('نشطة هذا الأسبوع', phones.seen7)}
  ${tile('نشطة هذا الشهر', phones.seen30)}
  ${tile('لعبت لعبة واحدة على الأقل', played.n)}
  ${tile('حسابات مسجّلة بالبريد', accounts.n)}
</div>
<h2>الألعاب</h2>
<div class="grid">
  ${tile('ألعاب بدأت', games.total)}
  ${tile('اليوم', games.d1)}
  ${tile('هذا الأسبوع', games.d7)}
  ${tile('انتهت حتى النهاية', games.finished)}
  ${tile('على جوال واحد', games.onephone)}
  ${tile('كل لاعب على جواله', games.total - games.onephone)}
</div>
<h2>آخر 14 يومًا</h2>
<table><tr><th>اليوم</th><th>هواتف جديدة</th><th>ألعاب بدأت</th></tr>
${days.map((d) => `<tr><td>${esc(d.day)}</td><td class="n">${d.phones}</td><td class="n">${d.games}</td></tr>`).join('')}
</table>
<h2>إصدارات التطبيق (آخر 30 يومًا)</h2>
<table><tr><th>الإصدار</th><th>النظام</th><th>هواتف</th></tr>
${versions.map((r) => `<tr><td>${esc(r.v ?? 'أقدم من 0.3.3')}</td><td>${os(r.os)}</td><td class="n">${r.n}</td></tr>`).join('') || '<tr><td colspan="3">لا يوجد</td></tr>'}
</table>`;
  }
}
