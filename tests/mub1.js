/* mub1_ — THE MUSE (META) BRAIN-WIRE CLIENT (Rodrigo's order, main
   chat 2026-12-18 ~20:57 EST: "put this machine together — EZBot as
   controller, do it right now"; the client half of the staged pack
   ~/workspace/your_files/ezbot-muse-brainwire-dec18/, BRAINWIRE-PATCH
   point C1, applied after the muse1_ video wiring landed).
   Proves:
   (1) SOURCE — C1 sits exactly where the patch puts it: immediately
       after the da1_ PROVIDERS-push block, before da1State(); the
       guarded push carries { id: "meta", name: "Muse (Meta)",
       roleKey: "mus1_role", wired: false }; the main PROVIDERS array
       is NOT edited (no "meta" inside it — the push is the only
       entry); the mus1_role lines are trilingual (EN/ES/PT, exact);
       mus1KeySaved() reads the ad_last4_meta display marker only;
       mus1Judge() falls back on no-key / empty / throw; NO key value
       anywhere in the block; the Music Eye build's own I18N_MUS1 is
       untouched (the staged const name collided with it — the wire's
       const is I18N_MUS1_META; see the builder note in app.js).
   (2) RUNTIME (iPhone emulation, dg1_ harness shape) — the Settings
       key shelf renders the Muse (Meta) room with the same shape as
       the Deepgram room: password input, Save + Test buttons, status
       line, role line through t() with the "· Pass 2" suffix
       (wired:false), Not-connected badge; the shelf now holds 26
       rooms; Save posts through the EXISTING save-key flow with
       provider "meta" (wire body captured + shape-checked, input
       cleared, ad_last4_meta lands, badge flips); Test posts through
       the existing test-key flow with provider "meta"; mus1Judge
       falls back with no key saved, answers from runBrain("meta")
       when a key is saved and the brain replies, and falls back
       again when the brain throws; the ES page shows the ES role
       line live; zero real page errors.
   HONEST STATE (client only): save-key / test-key / brain are
   INTERCEPTED here — nothing leaves the harness. The server points
   S1–S4 of the pack are NOT applied: against the real backend today
   the vault still refuses provider "meta" ("unknown provider") and
   Test has no meta branch, so a real Save/Test cannot succeed until
   the server half is deployed. wired:false says exactly that. */
const fs = require('fs');
const { launch, check, section, summary, BASE } = require('/home/hatch/workspace/autodirector-preview/tests/harness-wt1.js');
const ROOT = '/home/hatch/workspace/autodirector-preview/';
const SHOTS = '/home/hatch/workspace/autodirector-preview/shots-mub1/';
fs.mkdirSync(SHOTS, { recursive: true });

const FAKE_SESSION = JSON.stringify({ access_token: 'fake', refresh_token: 'fake', user: { id: 'test-user' } });
const FAKE_KEY = 'meta-test-key-0000Xy9z'; /* harness-only string, not a credential */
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
  const cap = { save: [], test: [], brain: [] };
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
  await page.route('**/functions/v1/brain*', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* asserted below */ }
    cap.brain.push(body);
    if (opts.brainFails) return route.fulfill({ status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'harness brain down' }) });
    return route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'MUSE ANSWER' }) });
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.evaluate(() => buildKeysList());
  return { page, errors, cap, ctx };
}

const cardShape = (page, id) => page.evaluate((pid) => {
  const input = document.querySelector(`[data-key-input="${pid}"]`);
  const card = input ? input.closest('.key-row') : null;
  return {
    exists: !!input,
    type: input ? input.type : null,
    save: !!document.querySelector(`[data-key-save="${pid}"]`),
    test: !!document.querySelector(`[data-key-test="${pid}"]`),
    status: !!document.querySelector(`[data-key-status="${pid}"]`),
    title: card ? (card.querySelector('h3') || {}).textContent : null,
    meta: card ? (card.querySelector('.meta') || {}).textContent : null,
    badge: card ? (card.querySelector('.badge') || {}).textContent : null,
    cards: document.querySelectorAll('#keys-list .key-row').length,
  };
}, id);

(async () => {
  section('MUB1 SOURCE — C1 after the da1_ push, main array untouched');
  {
    const app = fs.readFileSync(ROOT + 'app.js', 'utf8');
    const idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
    check('index bust is mub1 (app + css)', idx.includes('app.js?v=mub1') && idx.includes('styles.css?v=mub1'));
    const da1Push = app.indexOf('{ id: "higgsfield", name: "Higgsfield", role: "Video lane — API key", wired: false }');
    const blockAt = app.indexOf('const I18N_MUS1_META = {');
    const stateAt = app.indexOf('function da1State()');
    check('C1 sits after the da1_ push, before da1State()', da1Push > -1 && blockAt > da1Push && stateAt > blockAt,
      `da1Push=${da1Push} block=${blockAt} da1State=${stateAt}`);
    check('provider entry exact (guarded push)', app.includes('{ id: "meta", name: "Muse (Meta)", roleKey: "mus1_role", wired: false }'));
    check('exactly one meta provider entry', (app.match(/id: "meta"/g) || []).length === 1, 'count=' + (app.match(/id: "meta"/g) || []).length);
    const arrStart = app.indexOf('const PROVIDERS = [');
    const arrEnd = app.indexOf('];', arrStart);
    check('main PROVIDERS array NOT edited (no meta inside)', arrStart > -1 && !app.slice(arrStart, arrEnd).includes('"meta"'));
    check('role line EN', app.includes('mus1_role: "Muse Wonder — the top brain. Hard jobs only; everyday commands stay on the free lanes"'));
    check('role line ES', app.includes('mus1_role: "Muse Wonder — el cerebro mayor. Solo trabajos duros; lo diario sigue en los carriles gratis"'));
    check('role line PT', app.includes('mus1_role: "Muse Wonder — o cérebro maior. Só trabalhos duros; o dia a dia fica nas faixas grátis"'));
    check('merge loop present (I18N_MUS1_META → I18N)', app.includes('Object.assign(I18N[L], I18N_MUS1_META[L])'));
    check('Music Eye I18N_MUS1 untouched (exactly one)', (app.match(/const I18N_MUS1 = \{/g) || []).length === 1 && app.includes('mus1_title: "MUSIC EYE"'));
    check('mus1KeySaved reads ad_last4_meta only', app.includes('function mus1KeySaved()') && app.includes('localStorage.getItem("ad_last4_meta")'));
    check('mus1Judge present with fallback paths', app.includes('async function mus1Judge(task, input, fallback)') && app.includes('if (!mus1KeySaved()) return fallback();') && app.includes('runBrain("meta", task, input)'));
    const block = app.slice(blockAt, stateAt);
    check('no key value / no auth material in the block', !/Bearer|sk-[A-Za-z0-9]|api[_-]?key\s*[:=]\s*["\'][A-Za-z0-9]/i.test(block));
    check('generic save flow intact (one save-key call site)', (app.match(/callFn\("save-key"/g) || []).length === 1, 'call sites=' + (app.match(/callFn\("save-key"/g) || []).length);
    check('generic test flow intact (one test-key call site)', (app.match(/callFn\("test-key"/g) || []).length === 1, 'call sites=' + (app.match(/callFn\("test-key"/g) || []).length);
  }

  const { browser } = await launch();

  section('MUB1 RUNTIME — the Muse (Meta) room renders on the shelf');
  {
    const { page, errors, cap, ctx } = await makePage(browser);
    const shape = await cardShape(page, 'meta');
    check('room exists (password input)', shape.exists && shape.type === 'password', JSON.stringify(shape));
    check('Save + Test buttons + status line', shape.save && shape.test && shape.status);
    check('card title is Muse (Meta)', shape.title === 'Muse (Meta)', String(shape.title));
    check('role line via t() + Pass 2 suffix (wired:false)', !!shape.meta && shape.meta.startsWith('Muse Wonder — the top brain') && shape.meta.includes('· Pass 2'), String(shape.meta));
    check('badge starts Not connected', !!shape.badge && !shape.badge.includes('Xy9z'), String(shape.badge));
    check('shelf renders 26 rooms (25 + Muse)', shape.cards === 26, 'cards=' + shape.cards);
    const prov = await page.evaluate(() => {
      const p = PROVIDERS.find(x => x.id === 'meta');
      return { found: !!p, wired: p ? p.wired : null, keySaved: mus1KeySaved(), judgeType: typeof mus1Judge };
    });
    check('PROVIDERS carries meta, wired:false', prov.found && prov.wired === false, JSON.stringify(prov));
    check('mus1KeySaved() false with nothing saved', prov.keySaved === false);
    check('mus1Judge is a function', prov.judgeType === 'function');

    section('MUB1 RUNTIME — judge falls back with no key saved');
    const fell = await page.evaluate(async () => {
      const r = await mus1Judge('direct_package', { idea: 'x' }, () => ({ text: 'FELL BACK' }));
      return r && r.text;
    });
    check('no key → fallback answers', fell === 'FELL BACK', String(fell));
    check('no key → brain never called', cap.brain.length === 0, 'brain calls=' + cap.brain.length);

    section('MUB1 RUNTIME — Save rides the existing save-key flow');
    await page.evaluate((k) => { document.querySelector('[data-key-input="meta"]').value = k; document.querySelector('[data-key-save="meta"]').click(); }, FAKE_KEY);
    await page.waitForFunction(() => !!localStorage.getItem('ad_last4_meta'), null, { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(300);
    check('save posted provider "meta" + the typed key', cap.save.length === 1 && cap.save[0].provider === 'meta' && cap.save[0].key === FAKE_KEY, JSON.stringify(cap.save));
    const afterSave = await page.evaluate(() => ({
      last4: localStorage.getItem('ad_last4_meta'),
      input: document.querySelector('[data-key-input="meta"]').value,
      keySaved: mus1KeySaved(),
    }));
    check('ad_last4_meta landed from the server reply', afterSave.last4 === 'Xy9z', JSON.stringify(afterSave));
    check('input cleared immediately (key leaves the page)', afterSave.input === '');
    check('mus1KeySaved() true after save', afterSave.keySaved === true);
    const shape2 = await cardShape(page, 'meta');
    check('badge flips to Saved ••••Xy9z', !!shape2.badge && shape2.badge.includes('Xy9z'), String(shape2.badge));
    await page.screenshot({ path: SHOTS + '01-meta-card-saved.png' });

    section('MUB1 RUNTIME — Test rides the existing test-key flow');
    await page.evaluate(() => document.querySelector('[data-key-test="meta"]').click());
    await page.waitForFunction(() => (document.querySelector('[data-key-status="meta"]') || {}).textContent.length > 0, null, { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(300);
    check('test posted provider "meta"', cap.test.length === 1 && cap.test[0].provider === 'meta', JSON.stringify(cap.test));
    const status = await page.evaluate(() => document.querySelector('[data-key-status="meta"]').textContent);
    check('status line shows the ok answer', /key works|Connected|works/i.test(status), status);

    section('MUB1 RUNTIME — judge escalates when a key is saved');
    const judged = await page.evaluate(async () => {
      const r = await mus1Judge('direct_package', { idea: 'x' }, () => ({ text: 'FELL BACK' }));
      return r && r.text;
    });
    check('key saved + brain replies → Muse answers', judged === 'MUSE ANSWER', String(judged));
    check('brain called with provider "meta"', cap.brain.length === 1 && cap.brain[0].provider === 'meta' && cap.brain[0].task === 'direct_package', JSON.stringify(cap.brain));
    check('no real page errors', realErrors(errors).length === 0, realErrors(errors).join(' | '));
    await ctx.close();
  }

  section('MUB1 RUNTIME — judge falls back when the brain throws');
  {
    const { page, errors, cap, ctx } = await makePage(browser, { brainFails: true });
    await page.evaluate(() => { localStorage.setItem('ad_last4_meta', 'Xy9z'); });
    const fell = await page.evaluate(async () => {
      const r = await mus1Judge('direct_package', { idea: 'x' }, () => ({ text: 'FELL BACK' }));
      return r && r.text;
    });
    check('brain down → fallback answers, job never dies', fell === 'FELL BACK', String(fell));
    check('brain was attempted first', cap.brain.length === 1, 'brain calls=' + cap.brain.length);
    check('no real page errors', realErrors(errors).length === 0, realErrors(errors).join(' | '));
    await ctx.close();
  }

  section('MUB1 RUNTIME — ES page shows the ES role line');
  {
    const { page, errors, ctx } = await makePage(browser, { lang: 'es' });
    const shape = await cardShape(page, 'meta');
    check('role line ES live', !!shape.meta && shape.meta.startsWith('Muse Wonder — el cerebro mayor'), String(shape.meta));
    check('no real page errors', realErrors(errors).length === 0, realErrors(errors).join(' | '));
    await ctx.close();
  }

  await browser.close();
  process.exit(summary('mub1_') ? 1 : 0);
})().catch(e => { console.error('SUITE ERROR', e); process.exit(2); });
