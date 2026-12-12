import { Controller, Get, Header } from '@nestjs/common';
import { TV_PAGE } from './tv-page';

/** The TV page: open https://<server>/tv on the TV's browser. */
@Controller()
export class TvController {
  @Get('tv')
  @Header('content-type', 'text/html; charset=utf-8')
  @Header('cache-control', 'no-cache')
  page() { return TV_PAGE; }
}
