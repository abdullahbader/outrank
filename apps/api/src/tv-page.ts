// The TV page, served by the game server at /tv (open it once on the TV's browser).
// It is plain HTML and a small script on purpose: TV browsers are slow and often old.
// The TV shows a 4-letter code; the host types it in "Show on TV" on the phone. From then on the phone
// sends the public picture of the game (see game.gateway.ts), and this page draws it big.
export const TV_PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Outrank TV</title>
<style>
  :root { --bg:#F3F7F2; --card:#fff; --ink:#11301F; --dim:#587062; --faint:#97AA9D; --line:#DCE7DE; --mint:#E3F4E9;
    --green:#1E7A4C; --deep:#135A36; --field:#2FA266; --gold:#F0BE2E; --goldInk:#5A4200; --goldSoft:#FDF1CC; --bad:#C43F30; --badSoft:#FBE5E0; --badInk:#9A2E22; }
  * { box-sizing: border-box; margin: 0; }
  html, body { height: 100%; }
  body { background: var(--bg); color: var(--ink); font-family: "Segoe UI", Tahoma, Arial, sans-serif; font-size: 1.6vw; overflow: hidden; }
  .center { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 3vw; gap: 1.6vw; }
  .brand { font-size: 2.2vw; font-weight: 800; color: var(--green); letter-spacing: .05em; }
  .big { font-size: 3.6vw; font-weight: 800; line-height: 1.25; }
  .dim { color: var(--dim); }
  .code { direction: ltr; font-size: 13vw; font-weight: 900; letter-spacing: 2.5vw; padding: 1vw 3vw 1vw 5.5vw; border-radius: 2vw; background: var(--card); border: .3vw solid var(--green); color: var(--deep); line-height: 1.1; }
  .steps { font-size: 2vw; line-height: 1.7; color: var(--dim); }
  .steps b { color: var(--ink); }
  .en { direction: ltr; font-size: 1.4vw; color: var(--faint); }
  .game { height: 100%; display: flex; gap: 2.4vw; padding: 2vw 3vw; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .side { width: 30vw; display: flex; flex-direction: column; gap: 1.4vw; }
  .tags { display: flex; gap: .8vw; align-items: center; flex-wrap: wrap; }
  .tag { padding: .4vw 1.1vw; border-radius: 99px; font-weight: 700; font-size: 1.3vw; background: var(--card); border: .12vw solid var(--line); }
  .tag.dark { background: var(--ink); color: #fff; border-color: var(--ink); }
  .tag.open { background: var(--field); color: #fff; border-color: var(--field); }
  .found { margin-inline-start: auto; color: var(--deep); font-weight: 700; font-size: 1.4vw; }
  h1 { font-size: 3vw; line-height: 1.2; margin: 1vw 0 1.2vw; font-weight: 800; }
  .slots { flex: 1; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(6, 1fr); grid-auto-flow: column; gap: .7vw 1vw; min-height: 0; }
  .slot { display: flex; align-items: center; gap: 1vw; background: var(--card); border: .12vw solid var(--line); border-radius: 1.1vw; padding: 0 1.1vw; min-height: 0; }
  .slot.got { background: var(--mint); border-color: #CBE6D4; }
  .slot.r10 { background: #FFFBEE; border-color: #F3DC94; } .slot.r10.got { background: var(--goldSoft); }
  .slot.trap { background: #FFF8F6; border-color: #F2C9C1; } .slot.trap.got { background: var(--badSoft); }
  .rank { width: 3vw; height: 3vw; flex: none; border-radius: .8vw; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1.5vw; background: var(--mint); color: var(--deep); }
  .solid .rank, .got .rank { background: var(--green); color: #fff; }
  .r10 .rank { background: var(--gold); color: var(--goldInk); } .trap .rank { background: var(--bad); color: #fff; }
  .ans { flex: 1; min-width: 0; }
  .ans b { display: block; font-size: 1.7vw; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ans small { display: block; color: var(--dim); font-size: 1.1vw; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ans .who { color: var(--green); font-weight: 700; }
  .q { color: var(--faint); font-size: 2vw; font-weight: 800; }
  .pts { direction: ltr; font-weight: 800; font-size: 1.6vw; color: var(--green); }
  .r10 .pts { color: var(--goldInk); } .trap .pts { color: var(--badInk); }
  .card { background: var(--card); border: .12vw solid var(--line); border-radius: 1.6vw; padding: 1.6vw; }
  .turn { display: flex; align-items: center; gap: 1.4vw; }
  .ring { width: 9vw; height: 9vw; flex: none; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center;
    background: conic-gradient(var(--c, var(--green)) calc(var(--p, 1) * 360deg), #E6EEE8 0); position: relative; }
  .ring::before { content: ""; position: absolute; inset: .8vw; background: var(--card); border-radius: 50%; }
  .ring span { position: relative; font-size: 3.6vw; font-weight: 900; color: var(--c, var(--green)); line-height: 1; }
  .ring small { position: relative; font-size: 1vw; color: var(--dim); }
  .tname { font-size: 2.6vw; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
  .scores { flex: 1; display: flex; flex-direction: column; gap: 1vw; overflow: hidden; }
  .row { display: flex; align-items: center; gap: .9vw; }
  .av { width: 2.8vw; height: 2.8vw; flex: none; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 800; font-size: 1.3vw; }
  .bar { height: .55vw; border-radius: 1vw; background: #E6EEE8; overflow: hidden; direction: ltr; margin-top: .3vw; }
  .bar i { display: block; height: 100%; background: var(--field); border-radius: 1vw; }
  .row:first-child .bar i { background: var(--gold); }
  .grow { flex: 1; min-width: 0; }
  .line { display: flex; justify-content: space-between; font-weight: 700; font-size: 1.5vw; }
  .people { display: flex; flex-wrap: wrap; justify-content: center; gap: 2vw; max-width: 85vw; }
  .person { width: 9vw; display: flex; flex-direction: column; align-items: center; gap: .6vw; font-weight: 700; }
  .person .av { width: 6vw; height: 6vw; font-size: 2.8vw; }
  .win .av { width: 12vw; height: 12vw; font-size: 5.5vw; border: .5vw solid var(--gold); }
  .gold { color: #B88A0E; font-weight: 800; }
  .off { position: fixed; bottom: 1vw; inset-inline-start: 1vw; background: var(--badSoft); color: var(--badInk); padding: .5vw 1.2vw; border-radius: 99px; font-weight: 700; font-size: 1.2vw; display: none; }
  /* Big moments: the 10/11/12 suspense and the Wild / Streak cards (same timing as the phones). */
  #fx { position: fixed; inset: 0; z-index: 50; display: none; align-items: center; justify-content: center; flex-direction: column; text-align: center; overflow: hidden; }
  #fx.on { display: flex; }
  .sus { background: var(--bg); }
  .sus .glow { position: absolute; width: 50vw; height: 50vw; border-radius: 50%; background: var(--goldSoft); opacity: .8; }
  .sus .rg { position: absolute; border-radius: 50%; border: .2vw solid #CBE6D4; animation: pulse 1s ease-out infinite; }
  @keyframes pulse { 0% { transform: scale(.94); opacity: .35; } 30% { opacity: .9; } 100% { transform: scale(1.08); opacity: .35; } }
  .fxin { position: relative; display: flex; flex-direction: column; align-items: center; gap: 1.2vw; padding: 0 4vw; }
  .drum { font-size: 6vw; line-height: 1; animation: hit 1s ease-in-out infinite; }
  @keyframes hit { 0%, 100% { transform: scale(1); } 10% { transform: scale(1.18) rotate(-6deg); } }
  .who { display: flex; align-items: center; gap: .8vw; background: var(--card); border: .12vw solid var(--line); border-radius: 99px; padding: .4vw 1.4vw .4vw .4vw; font-weight: 700; font-size: 1.8vw; }
  [dir=rtl] .who { padding: .4vw .4vw .4vw 1.4vw; }
  .fxans { font-size: 4.4vw; font-weight: 900; line-height: 1.15; max-width: 85vw; }
  .tiles { display: flex; gap: 1.6vw; direction: ltr; margin-top: 1vw; }
  .tile { width: 10vw; height: 6.6vw; border-radius: 1.6vw; display: flex; align-items: center; justify-content: center; font-size: 3.2vw; font-weight: 900; opacity: .5; transition: transform .12s, opacity .12s, box-shadow .12s; }
  .tile.g { background: var(--gold); color: var(--goldInk); border-bottom: .5vw solid #C99A12; }
  .tile.b { background: var(--bad); color: #fff; border-bottom: .5vw solid #952D21; }
  .tile.lit { opacity: 1; transform: scale(1.12); box-shadow: 0 0 0 .5vw #fff, 0 0 0 .9vw currentColor; }
  .tile.g.lit { box-shadow: 0 0 0 .5vw #fff, 0 0 0 .9vw var(--gold); } .tile.b.lit { box-shadow: 0 0 0 .5vw #fff, 0 0 0 .9vw var(--bad); }
  .beats { display: flex; gap: .5vw; direction: ltr; margin-top: 2vw; align-items: center; }
  .beats i { width: 4vw; height: 1vw; border-radius: 1vw; background: var(--line); transition: background .2s; }
  .beats i.on { background: var(--ink); }
  .boom-good { background: var(--field); color: #fff; } .boom-bad { background: var(--bad); color: #fff; }
  .rays { position: absolute; width: 160vmax; height: 160vmax; background: repeating-conic-gradient(rgba(255,255,255,.09) 0 9deg, transparent 9deg 18deg); border-radius: 50%; animation: spin 40s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .giant { font-size: 13vw; font-weight: 900; line-height: 1; direction: ltr; text-shadow: 0 .5vw 0 rgba(0,0,0,.2); animation: pop .6s cubic-bezier(.2,1.6,.4,1) both; }
  @keyframes pop { 0% { transform: scale(.5); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
  .badge { width: 9vw; height: 9vw; border-radius: 50%; background: var(--gold); color: var(--goldInk); border-bottom: .6vw solid #C99A12; display: flex; flex-direction: column; align-items: center; justify-content: center; font-weight: 900; font-size: 2vw; animation: pop .6s cubic-bezier(.2,1.6,.4,1) both; }
  .badge span { font-size: 3.2vw; line-height: 1; }
  .trapt { width: 9vw; height: 9vw; border-radius: 2.4vw; background: #fff; border-bottom: .5vw solid #952D21; display: flex; align-items: center; justify-content: center; font-size: 6vw; transform: rotate(-6deg); }
  .shake { animation: shake .3s linear 2; }
  @keyframes shake { 25% { transform: translateX(-1vw); } 75% { transform: translateX(1vw); } }
  .msg { font-size: 2.4vw; font-weight: 800; max-width: 80vw; }
  .score { display: flex; align-items: center; gap: 1vw; background: #fff; color: var(--ink); border-radius: 99px; padding: .5vw 1.8vw .5vw .5vw; font-weight: 700; font-size: 1.8vw; border-bottom: .4vw solid rgba(0,0,0,.2); margin-top: 1.6vw; }
  [dir=rtl] .score { padding: .5vw .5vw .5vw 1.8vw; }
  .score .n { direction: ltr; display: flex; gap: .7vw; color: var(--dim); } .score .n b { color: var(--green); font-weight: 900; }
  .boom-bad .score .n b { color: var(--bad); }
  .flash { position: absolute; inset: 0; background: #fff; animation: flash .25s ease-out forwards; }
  @keyframes flash { to { opacity: 0; } }
  .conf { position: absolute; top: -3vh; width: .9vw; height: 1.6vw; border-radius: .2vw; animation: fall linear forwards; }
  @keyframes fall { to { transform: translateY(110vh) rotate(720deg); } }
  .pu { background: rgba(243,247,242,.9); }
  .card2 { position: relative; width: 30vw; padding: 3.4vw 2vw; border-radius: 2.6vw; color: #fff; display: flex; flex-direction: column; align-items: center; gap: 1vw; animation: drop .7s cubic-bezier(.2,1.4,.5,1) both; box-shadow: 0 2vw 3vw rgba(147,59,30,.35); }
  .card2::before { content: ""; position: absolute; inset: 1vw; border: .15vw dashed rgba(255,255,255,.4); border-radius: 1.8vw; }
  .card2.wild { background: #C4532D; border-bottom: .9vw solid #933B1E; } .card2.streak { background: #24789F; border-bottom: .9vw solid #195775; width: 27vw; }
  @keyframes drop { 0% { transform: translateY(-60vh) rotate(-12deg); } 100% { transform: translateY(0) rotate(-3deg); } }
  .face { width: 9vw; height: 9vw; border-radius: 50%; background: #fff; display: flex; align-items: center; justify-content: center; font-size: 6vw; }
  .cname { display: flex; align-items: baseline; gap: 1vw; font-size: 4.4vw; font-weight: 900; }
  .cname b { direction: ltr; font-size: 5vw; }
  .csub { font-size: 1.5vw; font-weight: 600; max-width: 24vw; }
  .ex { display: flex; gap: .6vw; direction: ltr; } .ex span { padding: .4vw 1vw; border-radius: 99px; font-weight: 800; font-size: 1.3vw; background: rgba(255,255,255,.2); } .ex span + span { background: #fff; color: var(--badInk); }
  .spark { position: absolute; font-size: 4vw; animation: tw 1.2s ease-in-out infinite; }
  @keyframes tw { 50% { opacity: .5; transform: scale(1.15); } }
  .out { animation: fade .2s ease-in forwards; } @keyframes fade { to { opacity: 0; } }
</style>
</head>
<body>
<div id="app"><div class="center"><div class="brand">OUTRANK</div><div class="dim">…</div></div></div>
<div id="off" class="off"></div>
<div id="fx"></div>
<script src="/socket.io/socket.io.js"></script>
<script>
(function () {
  var T = {
    ar: { pair1: 'على جوال المضيف: اضغط <b>اعرض على التلفاز</b>', pair2: 'ثم اكتب هذا الرمز', pairEn: 'On the host\\'s phone: tap Show on TV, then type this code',
      ready: 'استعدوا!', joinWith: 'ادخلوا من التطبيق بالرمز', waitStart: 'بانتظار المضيف ليبدأ…', q: 'سؤال', tie: 'سؤال الحسم', open: 'مفتوح للجميع',
      found: 'وجدتم {n} من 12', turn: 'الدور على', next: 'بعده: {n}', secs: 'ثانية', ranking: 'الترتيب', firstTo: 'الأول إلى {n}', answers: 'الإجابات',
      openHint: 'السؤال مفتوح: أول من يجيب يأخذ النقاط', winner: 'الفائز', winners: 'الفائزون', offline: 'انقطع الاتصال… نعيد المحاولة',
      susAnswer: 'إجابة {n} هي…', susQ: '+20 أم فخ؟', combo: 'كومبو 11 + 12!', golden: '{n}: إجابة ذهبية!', trap: 'فخ!', trapWas: '{n} كانت الإجابة رقم {r}', passes: 'الدور ينتقل إلى {n}…',
      wild: 'وايلد', streak: 'ستريك', wildSub: '{n} لعب وايلد: إجابته القادمة تُحسب ×{m}', streakSub: '{n} مشتعل: إجابة إضافية' },
    en: { pair1: 'On the host\\'s phone, tap <b>Show on TV</b>', pair2: 'then type this code', pairEn: '',
      ready: 'Get ready!', joinWith: 'Join in the app with the code', waitStart: 'Waiting for the host to start…', q: 'Question', tie: 'Tiebreak', open: 'Open to everyone',
      found: '{n} of 12 found', turn: 'Turn of', next: 'Next: {n}', secs: 'seconds', ranking: 'Ranking', firstTo: 'First to {n}', answers: 'The answers',
      openHint: 'Open question: first to answer takes the points', winner: 'Winner', winners: 'Winners', offline: 'Connection lost… retrying',
      susAnswer: "{n}'s answer is…", susQ: '+20 or a trap?', combo: '11 + 12 combo!', golden: '{n}: golden answer!', trap: 'Trap!', trapWas: '{n} was answer #{r}', passes: 'Turn passes to {n}…',
      wild: 'Wild', streak: 'Streak', wildSub: '{n} played Wild: their next answer counts ×{m}', streakSub: '{n} is on fire: one more answer' }
  };
  var COLORS = ['#1E7A4C', '#24789F', '#E2A81E', '#C4532D', '#2E8C80', '#5B7DB1', '#8A9A3B', '#B36A3C'];
  var lang = /^en/i.test(navigator.language || '') ? 'en' : 'ar';
  var app = document.getElementById('app'), off = document.getElementById('off');
  var code = null, view = null, clockOffset = 0, cats = {};
  try { code = localStorage.getItem('outrank.tvScreen'); } catch (e) {}

  function t(k, n, r) { return (T[lang][k] || T.en[k] || k).replace('{n}', n).replace('{m}', r).replace('{r}', r); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function L(x) { if (x == null) return ''; if (typeof x === 'string') return x; return x[lang] || x.en || x.ar || ''; }
  function tint(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return COLORS[h % COLORS.length]; }
  function people() {
    var all = (view.departed || []).concat(view.players || []), m = {};
    all.forEach(function (p) { m[p.id] = p; });
    return m;
  }
  function avatar(p, id) {
    var name = p ? p.name : '?', em = p && p.emoji;
    return '<div class="av" style="background:' + ((p && p.color) || tint(id || name)) + '">' + esc(em || name.trim().charAt(0).toUpperCase()) + '</div>';
  }
  function setLang(l) {
    if (l !== 'ar' && l !== 'en') return;
    lang = l;
    document.documentElement.lang = l;
    document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  }

  function drawPair() {
    app.innerHTML = '<div class="center"><div class="brand">OUTRANK</div>' +
      '<div class="steps">' + t('pair1') + '<br>' + t('pair2') + '</div>' +
      '<div class="code">' + esc(code || '····') + '</div>' +
      (lang === 'ar' ? '<div class="en">' + T.ar.pairEn + '</div>' : '') + '</div>';
  }

  function secondsLeft() {
    var tm = view.timer;
    if (!tm) return null;
    if (tm.deadline == null) return Math.ceil((tm.remainingMs || 0) / 1000);
    var total = Math.ceil(tm.totalMs / 1000);
    return Math.min(total, Math.max(0, Math.ceil((tm.deadline - (Date.now() + clockOffset)) / 1000)));
  }

  function drawTurn() {
    var el = document.getElementById('turn');
    if (!el || !view.round) return;
    var r = view.round, P = people();
    if (view.phase === 'results' || r.finished) { el.innerHTML = '<div class="big" style="text-align:center">' + t('answers') + '</div>'; return; }
    if (r.open) { el.innerHTML = '<div class="big" style="font-size:2.2vw;text-align:center">' + t('openHint') + '</div>'; return; }
    var id = r.turn && r.turn.playerId;
    if (!id) { el.innerHTML = ''; return; }
    var s = secondsLeft(), total = view.timer ? Math.max(1, Math.ceil(view.timer.totalMs / 1000)) : 1;
    var c = r.turn.awaitingStreakDecision ? '#E07A1F' : s !== null && s <= 5 ? '#C43F30' : '#1E7A4C';
    el.innerHTML = '<div class="turn"><div class="ring" style="--p:' + (s === null ? 1 : Math.max(0, Math.min(1, s / total))) + ';--c:' + c + '"><span>' + (s === null ? '–' : s) + '</span><small>' + t('secs') + '</small></div>' +
      '<div class="grow"><div class="dim">' + t('turn') + '</div><div class="tname">' + esc(P[id] ? P[id].name : '?') + '</div>' +
      (r.nextPlayerId && P[r.nextPlayerId] ? '<div class="dim">' + esc(t('next', P[r.nextPlayerId].name)) + '</div>' : '') + '</div></div>';
  }

  function drawGame() {
    var r = view.round, P = people();
    var found = r.slots.filter(function (s) { return s.claimedBy; }).length;
    var slots = r.slots.map(function (s) {
      var cls = 'slot' + (s.rank === 10 ? ' r10' : s.rank >= 11 ? ' trap' : '') + (s.claimedBy ? ' got' : '') + (r.finished ? ' solid' : '');
      var text = s.text ? L(s.text) : null;
      var pts = s.points > 0 ? '+' + s.points : String(s.points).replace('-', '−');
      var who = s.claimedBy && P[s.claimedBy] ? '<span class="who">' + esc(P[s.claimedBy].name) + '</span>' : '';
      var note = s.claimedBy && s.valueNote ? esc(L(s.valueNote)) : '';
      return '<div class="' + cls + '"><div class="rank">' + s.rank + '</div>' +
        (text ? '<div class="ans"><b>' + esc(text) + '</b>' + (who || note ? '<small>' + who + (who && note ? ' · ' : '') + note + '</small>' : '') + '</div>' : '<div class="ans q">?</div>') +
        '<div class="pts">' + pts + '</div></div>';
    }).join('');
    var target = Math.max(1, view.targetScore || 1);
    var scores = (view.leaderboard || []).slice(0, 8).map(function (p) {
      return '<div class="row">' + avatar(P[p.id] || p, p.id) + '<div class="grow"><div class="line"><span>' + esc(p.name) + '</span><span>' + p.score + '</span></div>' +
        '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, p.score / target * 100)) + '%"></i></div></div></div>';
    }).join('');
    app.innerHTML = '<div class="game"><div class="main"><div class="tags">' +
      '<span class="tag dark">' + esc(L(cats[r.categoryId]) || r.categoryId) + '</span>' +
      '<span class="tag">' + (r.isTiebreak ? t('tie') : t('q') + ' ' + r.number) + '</span>' +
      (r.open ? '<span class="tag open">' + t('open') + '</span>' : '') +
      '<span class="found">' + t('found', found) + '</span></div>' +
      '<h1>' + esc(L(r.title)) + '</h1><div class="slots">' + slots + '</div></div>' +
      '<div class="side"><div class="card" id="turn"></div><div class="card scores"><div class="line" style="font-size:1.8vw"><span>' + t('ranking') + '</span><span class="dim" style="font-size:1.2vw">' + t('firstTo', view.targetScore) + '</span></div>' + scores + '</div></div></div>';
    drawTurn();
  }

  function drawLobby() {
    var P = people();
    app.innerHTML = '<div class="center"><div class="big" style="font-size:5vw">' + t('ready') + '</div>' +
      (view.code && !view.hostOnly ? '<div class="dim" style="font-size:2vw">' + t('joinWith') + '</div><div class="code" style="font-size:8vw">' + esc(view.code) + '</div>' : '') +
      '<div class="people">' + (view.players || []).map(function (p) { return '<div class="person">' + avatar(P[p.id], p.id) + '<span>' + esc(p.name) + '</span></div>'; }).join('') + '</div>' +
      '<div class="dim" style="font-size:1.8vw">' + t('waitStart') + '</div></div>';
  }

  function drawFinal() {
    var P = people(), s = view.summary || { players: [] };
    var wins = s.players.filter(function (p) { return p.won; }), rest = s.players.filter(function (p) { return !p.won; }).slice(0, 8);
    app.innerHTML = '<div class="center"><div class="gold" style="font-size:2.4vw">' + (wins.length > 1 ? t('winners') : t('winner')) + '</div>' +
      '<div class="people">' + wins.map(function (p) { return '<div class="person win" style="width:auto">' + avatar(P[p.id] || p, p.id) + '<div class="big" style="font-size:4.4vw">' + esc(p.name) + '</div><div class="gold" style="font-size:3vw">' + p.score + '</div></div>'; }).join('') + '</div>' +
      '<div class="people">' + rest.map(function (p) { return '<div class="person"><span class="dim">' + p.position + '</span>' + avatar(P[p.id] || p, p.id) + '<span>' + esc(p.name) + '</span><span>' + p.score + '</span></div>'; }).join('') + '</div></div>';
  }

  function draw() {
    if (!view || !view.phase) return drawPair();
    if (view.hostLocale) setLang(view.hostLocale);
    if (view.phase === 'lobby') drawLobby();
    else if (view.phase === 'finished') drawFinal();
    else if (view.round) drawGame();
    else drawPair();
  }
  function show(v) {
    view = v;
    if (v && v.serverNow) clockOffset = v.serverNow - Date.now();
    draw();
  }

  // ───── big moments (the same ones the phones show)
  var fx = document.getElementById('fx'), fxTimers = [], fxUntil = 0;
  function fxClear() { fxTimers.forEach(clearTimeout); fxTimers = []; fx.className = ''; fx.innerHTML = ''; }
  function later(ms, f) { fxTimers.push(setTimeout(f, ms)); }
  function moments(events) {
    var find = function (type) { for (var i = 0; i < events.length; i++) if (events[i].type === type) return events[i]; return null; };
    var card = null;
    for (var i = 0; i < events.length; i++) if (events[i].type === 'card_activated' && (events[i].card === 'wild' || events[i].card === 'streak')) card = events[i];
    var ok = find('answer_confirmed'), combo = find('combo_11_12');
    if (card) play(function () { powerUp(card); }, card.card === 'wild' ? 3000 : 1900);
    if (ok && ok.rank >= 10) {
      var P = people(), slot = view.round ? view.round.slots.filter(function (s) { return s.rank === ok.rank; })[0] : null;
      var lb = (view.leaderboard || []).filter(function (r) { return r.id === ok.playerId; })[0];
      var turn = view.round && view.round.turn && view.round.turn.playerId !== ok.playerId ? view.round.turn.playerId : null;
      var m = { p: P[ok.playerId] || { name: '?' }, id: ok.playerId, rank: ok.rank, points: combo ? combo.points : ok.points, combo: !!combo,
        positive: !!combo || ok.points > 0, answer: slot && slot.text ? L(slot.text) : '', after: lb ? lb.score : 0,
        gained: (ok.points || 0) + (combo ? combo.points : 0), next: turn && P[turn] ? P[turn].name : null };
      play(function () { suspense(m); }, 7000);
    }
  }
  // One moment at a time: a Wild played just before a #10 shows first, then the suspense.
  function play(f, ms) {
    var wait = Math.max(0, fxUntil - Date.now());
    fxUntil = Date.now() + wait + ms;
    setTimeout(function () {
      fxClear(); f();
      setTimeout(function () { if (Date.now() >= fxUntil - 50) fxClear(); }, ms);
    }, wait);
  }
  function pts(n) { return (n > 0 ? '+' + n : String(n).replace('-', '−')); }

  function suspense(m) {
    fx.className = 'on sus';
    var rings = [1, 1.45, 1.9, 2.35].map(function (k) { return '<div class="rg" style="width:' + 20 * k + 'vw;height:' + 20 * k + 'vw"></div>'; }).join('');
    fx.innerHTML = '<div class="glow"></div>' + rings + '<div class="fxin"><div class="drum">🥁</div>' +
      '<div class="who">' + avatar(m.p, m.id) + '<span>' + esc(t('susAnswer', m.p.name)) + '</span></div>' +
      (m.answer ? '<div class="fxans">' + esc(m.answer) + '</div>' : '') +
      '<div class="dim" style="font-size:2.2vw;font-weight:800">' + t('susQ') + '</div>' +
      '<div class="tiles"><div class="tile g">+20</div><div class="tile b">−11</div><div class="tile b">−12</div></div>' +
      '<div class="beats"><i></i><i></i><i></i><i></i><i></i></div></div>';
    var tiles = fx.querySelectorAll('.tile'), bars = fx.querySelectorAll('.beats i');
    for (var b = 0; b < 5; b++) (function (b) { later(b * 1000, function () { bars[b].className = 'on'; }); })(b);
    var at = 0, step = 250, i = 0;
    while (at + step < 4850) {
      at += step; i += 1;
      (function (idx) { later(at, function () { for (var j = 0; j < 3; j++) tiles[j].classList.toggle('lit', j === idx); }); })(i % 3);
      step = Math.min(600, step * 1.12);
    }
    later(5000, function () { boom(m); });
  }

  function boom(m) {
    fx.className = 'on ' + (m.positive ? 'boom-good' : 'boom-bad');
    var before = m.after - m.gained;
    var score = '<div class="score">' + avatar(m.p, m.id) + '<span>' + esc(m.p.name) + '</span><span class="n"><span>' + before + '</span><span>→</span><b>' + m.after + '</b></span></div>';
    var body = m.positive
      ? '<div class="badge">' + (m.combo ? '🎉' : '⭐') + '<span>' + (m.combo ? '11+12' : '#' + m.rank) + '</span></div><div class="giant">' + pts(m.points) + '</div>' +
        '<div class="msg">' + esc(m.combo ? t('combo') : t('golden', m.answer || '#' + m.rank)) + '</div>' + score
      : '<div class="trapt">🪤</div><div class="big" style="font-size:5vw;color:#fff">' + t('trap') + '</div><div class="giant">' + pts(m.points) + '</div>' +
        '<div class="msg" style="font-size:1.8vw">' + esc(t('trapWas', m.answer || '?', m.rank)) + '</div>' + score +
        (m.next ? '<div style="font-size:1.4vw;font-weight:600;opacity:.85;margin-top:1.4vw">' + esc(t('passes', m.next)) + '</div>' : '');
    fx.innerHTML = (m.positive ? '<div class="rays"></div>' : '') + '<div class="fxin' + (m.positive ? '' : ' shake') + '">' + body + '</div>' + (m.positive ? confetti(90) : '') + '<div class="flash"></div>';
  }

  function confetti(n) {
    var c = ['#F0BE2E', '#ffffff', '#1E7A4C', '#24789F', '#C4532D', '#FDF1CC'], s = '';
    for (var i = 0; i < n; i++) s += '<i class="conf" style="left:' + (Math.random() * 100) + 'vw;background:' + c[i % c.length] + ';animation-duration:' + (1.6 + Math.random() * 1.6) + 's;animation-delay:' + (Math.random() * .6) + 's"></i>';
    return s;
  }

  function powerUp(e) {
    var P = people(), name = P[e.playerId] ? P[e.playerId].name : '?', wild = e.card === 'wild', mult = view.wildMultiplier || 5;
    fx.className = 'on pu';
    var sparks = [[-15, -18, 4], [14, -20, 3.4], [-17, 15, 3.2], [15, 17, 4.2], [-21, -1, 2.8], [21, 0, 3]].map(function (s) {
      return '<span class="spark" style="transform:translate(' + s[0] + 'vw,' + s[1] + 'vw);font-size:' + s[2] + 'vw">✨</span>';
    }).join('');
    fx.innerHTML = sparks + '<div class="card2 ' + e.card + '"><div class="face">' + (wild ? '🃏' : '🔥') + '</div>' +
      '<div class="cname">' + t(wild ? 'wild' : 'streak') + (wild ? '<b id="mult">×1</b>' : '') + '</div>' +
      '<div class="csub">' + esc(wild ? t('wildSub', name, mult) : t('streakSub', name)) + '</div>' +
      (wild ? '<div class="ex"><span>+4 → +' + 4 * mult + '</span><span>−11 → −' + 11 * mult + '</span></div>' : '') + '</div>';
    if (wild) for (var i = 2; i <= mult; i++) (function (i) { later(450 + ((i - 1) * 650) / (mult - 1 || 1), function () { var el = document.getElementById('mult'); if (el) el.textContent = '×' + i; }); })(i);
    later((wild ? 3000 : 1900) - 200, function () { fx.classList.add('out'); });
  }

  fetch('/categories').then(function (r) { return r.json(); }).then(function (list) {
    (list.categories || list).forEach(function (c) { cats[c.id] = c.name; });
    if (view) draw();
  }).catch(function () {});

  var socket = io({ auth: { tv: true }, transports: ['websocket', 'polling'], reconnectionDelay: 500, reconnectionDelayMax: 4000 });
  function claim() {
    socket.emit('tv:screen', { code: code }, function (res) {
      if (!res || !res.ok) return;
      code = res.code;
      try { localStorage.setItem('outrank.tvScreen', code); } catch (e) {}
      show(res.view || null);
    });
  }
  socket.on('connect', function () { off.style.display = 'none'; claim(); });
  socket.on('disconnect', function () { off.textContent = t('offline'); off.style.display = 'block'; });
  socket.on('tv:view', function (m) { show(m && m.view ? m.view : null); if (m && m.view && m.events && m.events.length) moments(m.events); });
  setInterval(function () { if (socket.connected) socket.emit('tv:screen', { code: code }, function () {}); }, 10 * 60 * 1000);
  setInterval(drawTurn, 250);
  draw();
})();
</script>
</body>
</html>`;
