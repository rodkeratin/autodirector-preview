/* muse1_ — SNOW GLOBE DANCE WIRED INTO THE LIBRARY (Rodrigo's order,
   main chat 2026-12-18 20:48 EST: "Do it — wire a Muse-made video
   into my EZBot test copy"). Proves:
   (1) FILES — index.html busts app.js + styles.css at ?v=muse1 and
       carries the #muse1-mount at the head of the Library screen;
       app.js carries the muse1_ block with EN/ES/PT strings;
       styles.css carries the card + overlay rules; the shipped film
       snow-globe-dance.mp4 is a real MP4 under the 20 MB web cap and
       snow-globe-poster.jpg is a real JPEG.
   (2) NOT A LIBRARY ITEM — the card never seeds localStorage
       ad_library: the Library stays the owner's own creations.
   (3) RUNTIME (iPhone emulation) — the card renders inside
       screen-projects with the right title, the poster loads, the
       overlay player opens on tap with the right <video> src, the
       film plays, and Close pauses + hides it. */
const fs = require('fs');
const { launch, newPage, check, section, summary, BASE } = require('/home/hatch/workspace/autodirector-preview/tests/harness-wt1.js');
const ROOT = '/home/hatch/workspace/autodirector-preview/';
const SHOTS = '/home/hatch/workspace/autodirector-preview/shots-muse1/';
fs.mkdirSync(SHOTS, { recursive: true });

function realErrors(errors) {
  return errors.filter(e => !/Failed to load resource/.test(e) && !/ez-greet/.test(e) && !/CORS policy/.test(e));
}

(async () => {
  section('MUSE1 FILES — bust, mount, block, media');
  {
    const js = fs.readFileSync(ROOT + 'app.js', 'utf8');
    const html = fs.readFileSync(ROOT + 'index.html', 'utf8');
    const css = fs.readFileSync(ROOT + 'styles.css', 'utf8');
    check('index bust is mub1 (app + css)', html.includes('app.js?v=mub1') && html.includes('styles.css?v=mub1')); /* mub1_ bust update, 2026-12-18 (was ?v=muse1; the Muse brain-wire client rides this stamp; covered by tests/mub1.js) */
    const mountAt = html.indexOf('id="muse1-mount"');
    const screenAt = html.indexOf('id="screen-projects"');
    const shelvesAt = html.indexOf('id="library-shelves"');
    check('mount sits inside the Library screen, above the shelves', screenAt > -1 && mountAt > screenAt && shelvesAt > mountAt);
    check('muse1 block present', js.includes('muse1_ — SNOW GLOBE DANCE'));
    check('film + poster constants', js.includes('const MUSE1_SRC = "snow-globe-dance.mp4"') && js.includes('const MUSE1_POSTER = "snow-globe-poster.jpg"'));
    check('title x3 languages', js.includes('Snow Globe Dance — Rodrigo & Muse') && js.includes('Baile en la Bola de Nieve — Rodrigo & Muse') && js.includes('Dança no Globo de Neve — Rodrigo & Muse'));
    check('player follows the t35 pattern (controls playsinline)', js.includes('id="muse1-video"') && js.includes('controls playsinline'));
    check('card CSS present', css.includes('.muse1-card') && css.includes('.muse1-poster'));
    check('overlay CSS present (vertical 9:16)', css.includes('.muse1-overlay') && css.includes('.muse1-overlay video') && css.includes('aspect-ratio:9/16'));
    const mp4 = fs.readFileSync(ROOT + 'snow-globe-dance.mp4');
    check('snow-globe-dance.mp4 is an MP4 (ftyp box)', mp4.slice(4, 8).toString() === 'ftyp', mp4.slice(4, 8).toString());
    check('snow-globe-dance.mp4 under the 20 MB web cap', mp4.length < 20 * 1024 * 1024, (mp4.length / 1048576).toFixed(1) + ' MiB');
    const jpg = fs.readFileSync(ROOT + 'snow-globe-poster.jpg');
    check('snow-globe-poster.jpg is a JPEG', jpg[0] === 0xFF && jpg[1] === 0xD8);
    check('EZ Call / EZ Coach brands untouched', js.includes('EZ Call') && js.includes('EZ Coach'));
  }

  const { browser, ctx } = await launch();
  const { page, errors, requests } = await newPage(ctx);

  section('MUSE1 RUNTIME — card on the Library screen');
  const diag = await page.evaluate(() => ({
    seam: typeof window.__muse1 === 'object' && !!window.__muse1,
    card: window.__muse1 ? window.__muse1.cardPresent() : false,
    inLibrary: !!document.querySelector('#screen-projects #muse1-card'),
    title: (document.querySelector('#muse1-card [data-i18n="muse1_title"]') || {}).textContent || '',
    posterOk: (() => { const im = document.querySelector('#muse1-card .muse1-poster img'); return !!im && im.naturalWidth > 0; })(),
    libSeeded: localStorage.getItem('ad_library'),
  }));
  check('diagnostic seam live', diag.seam);
  check('card rendered', diag.card);
  check('card lives inside the Library screen', diag.inLibrary);
  check('card title is the film title', diag.title === 'Snow Globe Dance — Rodrigo & Muse', diag.title);
  check('poster image loaded', diag.posterOk);
  check('Library NOT seeded (ad_library untouched)', diag.libSeeded === null, String(diag.libSeeded));

  await page.evaluate(() => { document.querySelector('[data-nav="projects"]').click(); });
  await page.waitForTimeout(500);
  check('card visible on the Library screen', await page.locator('#muse1-card').isVisible());
  await page.screenshot({ path: SHOTS + '01-library-card.png' });

  section('MUSE1 RUNTIME — overlay player');
  await page.click('#muse1-open');
  await page.waitForTimeout(600);
  const open = await page.evaluate(() => ({
    isOpen: window.__muse1.isOpen(),
    src: (document.getElementById('muse1-video') || {}).getAttribute ? document.getElementById('muse1-video').getAttribute('src') : null,
    poster: (document.getElementById('muse1-video') || {}).getAttribute ? document.getElementById('muse1-video').getAttribute('poster') : null,
  }));
  check('overlay opens on tap', open.isOpen);
  check('video src is the shipped film', open.src === 'snow-globe-dance.mp4', String(open.src));
  check('video poster is the shipped poster', open.poster === 'snow-globe-poster.jpg', String(open.poster));
  check('film file was fetched', requests.some(u => u.includes('snow-globe-dance.mp4')));
  await page.waitForFunction(() => { const v = document.getElementById('muse1-video'); return v && v.readyState >= 1; }, { timeout: 15000 }).catch(() => {});
  const play = await page.evaluate(() => { const v = document.getElementById('muse1-video'); return v ? { readyState: v.readyState, duration: v.duration, paused: v.paused } : null; });
  check('video metadata loaded (duration ~20 s)', !!play && play.duration > 19 && play.duration < 21, JSON.stringify(play));
  await page.waitForTimeout(1200);
  const t1 = await page.evaluate(() => { const v = document.getElementById('muse1-video'); return v ? v.currentTime : -1; });
  check('video is playing (time advances)', t1 > 0.2, 'currentTime=' + t1);
  await page.screenshot({ path: SHOTS + '02-player-open.png' });

  await page.click('#muse1-close');
  await page.waitForTimeout(300);
  const closed = await page.evaluate(() => {
    const v = document.getElementById('muse1-video');
    return { isOpen: window.__muse1.isOpen(), paused: v ? v.paused : null };
  });
  check('close hides the overlay', closed.isOpen === false);
  check('close pauses the film', closed.paused === true);

  check('no real page errors', realErrors(errors).length === 0, realErrors(errors).join(' | '));

  await browser.close();
  process.exit(summary('muse1') ? 1 : 0);
})().catch(e => { console.error('SUITE ERROR', e); process.exit(2); });
