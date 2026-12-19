/* dg1_ — THE DEEPGRAM KEY ROOM (Rodrigo's order via Higgsfield chat,
   2026-12-18 14:07 EST: a box in Settings for his one-time Deepgram
   key — the streaming ear's key, Command Room cr1_).
   Proves: the Settings key shelf (data-driven from PROVIDERS) renders
   a Deepgram room with the same shape as every other room — password
   input, Save + Test buttons, status line; Save posts through the
   EXISTING save-key flow with provider "deepgram" (the wire body is
   captured and shape-checked); the saved state lands exactly like the
   other rooms (ad_last4_deepgram marker + badge after rebuild); Test
   posts through the existing test-key flow with provider "deepgram";
   the server state read path (keys-status → applyKeyStatus) includes
   deepgram — a keys-status answer listing deepgram flips its badge
   to Connected with the last4; the what-it-powers line is trilingual
   (dg1_role via roleKey → t(), EN/ES/PT pages checked live); no
   other room is disturbed (25 cards, Groq + Polly neighbors intact);
   zero page errors. save-key / test-key / keys-status are
   intercepted — nothing leaves the harness.
   SERVER NOTE (not asserted here — the parent deploys it): the
   save-key edge function's KNOWN allowlist must gain "deepgram" or
   a real save answers 400 unknown-provider; test-key treats any
   non-stub provider as a brain, so "deepgram" also belongs in
   _shared/providers.ts STUB_PROVIDERS for an honest Test answer. */
const fs = require('fs');
const { launch, check, section, summary, BASE } = require('/home/hatch/workspace/autodirector-preview/tests/harness-wt1.js');
const ROOT = '/home/hatch/workspace/autodirector-preview/';
const SHOTS = '/home/hatch/workspace/autodirector-preview/shots-dg1/';
fs.mkdirSync(SHOTS, { recursive: true });

const FAKE_SESSION = JSON.stringify({ access_token: 'fake', refresh_token: 'fake', user: { id: 'test-user' } });
const FAKE_KEY = 'dg-test-key-0000Xy9z'; /* harness-only string, not a credential */
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };

function realErrors(errors) {
  return errors.filter(e => !/Failed to load resource/.test(e) && !/ez-greet/.test(e) && !/CORS policy/.test(e));
}

async function makePage(browser, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    locale: 'en-US',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  await page.addInitScript(`try { localStorage.setItem('ad_session', ${JSON.stringify(FAKE_SESSION)}); } catch(e){}
    try { localStorage.setItem('ad_lang', '${opts.lang || 'en'}'); } catch(e){}`);
  const cap = { save: [], test: [], status: 0 };
  await page.route('**/functions/v1/save-key*', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* asserted below */ }
    cap.save.push(body);
    return route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true, provider: body.provider, last4: 'Xy9z' }) });
  });
  await page.route('**/functions/v1/test-key*', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* asserted below */ }
    cap.test.push(body);
    return route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true, provider: body.provider, note: 'key works' }) });
  });
  await page.route('**/functions/v1/keys-status*', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    cap.status++;
    return route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true, keys: [{ provider: 'deepgram', last4: 'Xy9z' }] }) });
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.evaluate(() => buildKeysList());
  return { page, errors, cap, ctx };
}

const cardMeta = (page, id) => page.evaluate((pid) => {
  const input = document.querySelector(`[data-key-input="${pid}"]`);
  const card = input ? input.closest('.key-row') : null;
  return card ? (card.querySelector('.meta') || {}).textContent : null;
}, id);

(async () => {
  section('DG1 SOURCE — the room is a PROVIDERS entry on the existing shelf');
  {
    const app = fs.readFileSync(ROOT + 'app.js', 'utf8');
    const idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
    check('PROVIDERS entry: deepgram room exists', app.includes('{ id: "deepgram",   name: "Deepgram"'));
    check('entry carries roleKey dg1_role + wired:false', app.includes('roleKey: "dg1_role", wired: false }'));
    check('buildKeysList renders roleKey through t()', app.includes('p.roleKey ? t(p.roleKey) : p.role'));
    check('role line EN', app.includes('dg1_role: "Streaming ear — Rod hears your words as you speak them"'));
    check('role line ES', app.includes('dg1_role: "Oído en vivo — Rod escucha tus palabras mientras las dices"'));
    check('role line PT', app.includes('dg1_role: "Ouvido ao vivo — Rod ouve suas palavras enquanto você fala"'));
    check('generic save flow intact (saveKey → callFn save-key)', app.includes('callFn("save-key", { provider, key })'));
    check('generic test flow intact (testKey → callFn test-key)', app.includes('callFn("test-key", { provider })'));
    check('no second save machinery (one save-key call site)', (app.match(/callFn\("save-key"/g) || []).length === 1, 'call sites=' + (app.match(/callFn\("save-key"/g) || []).length);
    check('index bust: app.js?v=mub1 + styles.css?v=mub1', idx.includes('app.js?v=mub1') && idx.includes('styles.css?v=mub1')); /* mub1_ bust update, 2026-12-18 (was ?v=fix1, stale through muse1; the Muse brain-wire client rides this stamp; covered by tests/mub1.js) */
  }

  const { browser } = await launch();

  section('DG1 LIVE — the room renders, saves, tests, and shows server state');
  {
    const { page, errors, cap, ctx } = await makePage(browser);
    const shape = await page.evaluate(() => {
      const input = document.querySelector('[data-key-input="deepgram"]');
      const card = input ? input.closest('.key-row') : null;
      return {
        exists: !!input,
        type: input ? input.type : null,
        save: !!document.querySelector('[data-key-save="deepgram"]'),
        test: !!document.querySelector('[data-key-test="deepgram"]'),
        status: !!document.querySelector('[data-key-status="deepgram"]'),
        title: card ? (card.querySelector('h3') || {}).textContent : null,
        cards: document.querySelectorAll('#keys-list .key-row').length,
        groq: !!document.querySelector('[data-key-input="groq"]'),
        polly: !!document.querySelector('[data-key-input="polly"]'),
      };
    });
    check('Deepgram card exists with password input', shape.exists && shape.type === 'password', JSON.stringify(shape));
    check('Save + Test buttons + status line on the card', shape.save && shape.test && shape.status);
    check('card title is Deepgram', shape.title === 'Deepgram', shape.title);
    check('shelf renders 26 rooms (25 + Muse (Meta))', shape.cards === 26, 'cards=' + shape.cards); /* mub1_ count update, 2026-12-18 (was 25; the mus1_ brain-wire push adds the Muse (Meta) room; covered by tests/mub1.js) */
    check('neighbor rooms undisturbed (Groq + Polly present)', shape.groq && shape.polly);
    check('role line EN on the card', (await cardMeta(page, 'deepgram')) === 'Streaming ear — Rod hears your words as you speak them · Pass 2', await cardMeta(page, 'deepgram'));

    /* SAVE — through the existing flow, wire body shape-checked */
    await page.evaluate((k) => { document.querySelector('[data-key-input="deepgram"]').value = k; document.querySelector('[data-key-save="deepgram"]').click(); }, FAKE_KEY);
    await page.waitForFunction(() => !!localStorage.getItem('ad_last4_deepgram'), null, { timeout: 6000 });
    check('save posted exactly once', cap.save.length === 1, 'posts=' + cap.save.length);
    check('save body: provider is deepgram', cap.save[0] && cap.save[0].provider === 'deepgram', JSON.stringify(cap.save[0] || {}));
    check('save body: key is what was typed', cap.save[0] && cap.save[0].key === FAKE_KEY);
    check('last4 marker stored for display (Xy9z)', await page.evaluate(() => localStorage.getItem('ad_last4_deepgram')) === 'Xy9z');
    const afterSave = await page.evaluate(() => {
      const input = document.querySelector('[data-key-input="deepgram"]');
      const card = input.closest('.key-row');
      return { badge: (card.querySelector('.badge') || {}).textContent, cleared: input.value === '' };
    });
    check('badge shows saved + last4 after save', /Xy9z/.test(afterSave.badge), afterSave.badge);
    check('input cleared after save (key leaves the page)', afterSave.cleared);

    /* TEST — through the existing flow */
    await page.evaluate(() => document.querySelector('[data-key-test="deepgram"]').click());
    await page.waitForFunction(() => (document.querySelector('[data-key-status="deepgram"]') || {}).textContent.length > 0, null, { timeout: 6000 });
    check('test posted exactly once with provider deepgram', cap.test.length === 1 && cap.test[0].provider === 'deepgram', JSON.stringify(cap.test));

    /* STATE READ PATH — keys-status answer flips the badge to Connected */
    await page.evaluate(() => { serverKeyLast4 = null; return refreshKeyStatus(); });
    await page.waitForFunction(() => {
      const input = document.querySelector('[data-key-input="deepgram"]');
      const badge = input && input.closest('.key-row') ? input.closest('.key-row').querySelector('.badge') : null;
      return badge && /Xy9z/.test(badge.textContent) && badge.className.includes('ok');
    }, null, { timeout: 6000 });
    check('keys-status was read', cap.status >= 1, 'reads=' + cap.status);
    check('badge shows Connected + last4 from the server answer', true);
    check('zero page errors (EN)', realErrors(errors).length === 0, realErrors(errors).join(' | '));
    await page.screenshot({ path: SHOTS + 'dg1-deepgram-room.png' }).catch(() => {});
    await ctx.close();
  }

  section('DG1 ES/PT — the what-it-powers line follows the app language');
  {
    const es = await makePage(browser, { lang: 'es' });
    check('role line ES on the card', (await cardMeta(es.page, 'deepgram')) === 'Oído en vivo — Rod escucha tus palabras mientras las dices · Pass 2', await cardMeta(es.page, 'deepgram'));
    check('zero page errors (ES)', realErrors(es.errors).length === 0, realErrors(es.errors).join(' | '));
    await es.ctx.close();
    const pt = await makePage(browser, { lang: 'pt' });
    check('role line PT on the card', (await cardMeta(pt.page, 'deepgram')) === 'Ouvido ao vivo — Rod ouve suas palavras enquanto você fala · Pass 2', await cardMeta(pt.page, 'deepgram'));
    check('zero page errors (PT)', realErrors(pt.errors).length === 0, realErrors(pt.errors).join(' | '));
    await pt.ctx.close();
  }

  await browser.close();
  process.exit(summary('dg1_') ? 1 : 0);
})().catch(e => { console.error('DG1 SUITE ERROR', e); process.exit(2); });
