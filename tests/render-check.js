// The Curling House v1.0.0 — headless render check: menu over the live
// loch, a real thrown stone via keyboard, a full end via the solver
// line, settings/accessibility toggles, M5 presentation assertions
// (Continue action, SVG icons, docked result card, motion sequence,
// fail state, frame rate), and the size sweep.
import path from 'node:path';
import { launchGame, makeChecker, GAME_DIR } from './browser-harness.js';

const { check, summary } = makeChecker('render-check');
const SHOTS = path.join(GAME_DIR, 'docs', 'screenshots');

async function waitPhase(page, phase, timeout = 30000) {
  await page.waitForFunction(
    (p) => window.__curling.state().phase === p, phase, { timeout });
}

const { page, errors, goto, shot, close } = await launchGame({ width: 1280, height: 720 });
try {
  await goto();
  check('hook version 1.0.0', await page.evaluate(() => window.__curling.version) === '1.0.0');
  check('menu over live scene', await page.evaluate(() =>
    window.__curling.state().screen === 'menu'
    && !document.getElementById('menu').classList.contains('hidden')));
  check('twelve end cards in three rinks, later ends locked', await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.end-card')];
    const heads = [...document.querySelectorAll('.rink-head')].map((h) => h.textContent);
    return cards.length === 12 && !cards[0].disabled && cards[1].disabled && cards[11].disabled
      && heads.join('|') === 'The Dawn Loch|Pine Hollow|Night Floodlit';
  }));
  check('menu panel fits twelve cards without clipping actions', await page.evaluate(() => {
    window.__menuFit = (() => { const p = document.getElementById('menu-panel');
      return p.scrollHeight + '/' + p.clientHeight; })();
    const panel = document.getElementById('menu-panel');
    const actions = document.getElementById('menu-actions').getBoundingClientRect();
    const r = panel.getBoundingClientRect();
    return r.top >= -2 && r.bottom <= innerHeight + 2
      && actions.bottom <= r.bottom && panel.scrollHeight <= panel.clientHeight + 2;
  }), await page.evaluate(() => window.__menuFit));
  check('continue action is the dominant menu button', await page.evaluate(() => {
    const c = document.getElementById('btn-continue');
    return c && !c.classList.contains('hidden') && c.textContent.includes('End I');
  }));
  await shot(path.join(SHOTS, 'menu-1280x720.png'));

  // Start End I with a real click, set a draw with real keys, release.
  await page.click('.end-card');
  await page.waitForTimeout(600);
  check('end I started', await page.evaluate(() =>
    window.__curling.state().screen === 'playing'
    && window.__curling.state().phase === 'aim'));
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('w');
  check('W chooses heavy stone', await page.evaluate(() =>
    window.__curling.state().weight === 'heavy'
    && document.getElementById('weight-toggle').textContent.includes('Heavy')));
  await page.keyboard.press('w');
  await page.keyboard.press('w');
  check('W cycles back to standard', await page.evaluate(() =>
    window.__curling.state().weight === 'standard'));
  check('system chips live (no sealed chips)', await page.evaluate(() =>
    document.getElementById('chip-sweep').textContent.includes('Brooms')
    && !document.getElementById('sealed')));
  const shotState = await page.evaluate(() => window.__curling.state().shot);
  check('keys set aim -6 / power 21', shotState.aim === -6 && shotState.power === 21,
    JSON.stringify(shotState));
  await shot(path.join(SHOTS, 'gameplay-1280x720.png'));
  check('SVG icons render (no blank glyph buttons)', await page.evaluate(() =>
    ['btn-restart', 'btn-pause', 'btn-menu', 'aim-left', 'curl-toggle']
      .every((id) => document.getElementById(id).querySelector('svg'))));
  await page.keyboard.press(' ');
  await waitPhase(page, 'sliding', 5000);
  check('stone sliding after Space', true);
  // Motion sequence: release -> run -> settle approach.
  await page.waitForTimeout(650);
  await shot(path.join(SHOTS, 'motion-1-release.png'));
  await page.waitForTimeout(850);
  await shot(path.join(SHOTS, 'motion-2-run.png'));
  await page.waitForTimeout(700);
  await shot(path.join(SHOTS, 'sliding-1280x720.png'));
  // Denial while sliding costs nothing.
  await page.keyboard.press(' ');
  check('toast denial while sliding', await page.evaluate(() =>
    !document.getElementById('toast').classList.contains('hidden')));
  await waitPhase(page, 'aim');
  const after1 = await page.evaluate(() => window.__curling.state());
  check('draw counted, one stone thrown', after1.thrown === 1 && after1.score.red === 1,
    JSON.stringify(after1.score));

  // Finish the end with two more draws (solver-grade lines) via hook.
  for (const s of [{ aim: 4, power: 21, spin: -1 }, { aim: -2, power: 22, spin: 1 }]) {
    await page.evaluate((shotDef) => { window.__curling.setShot(shotDef); window.__curling.release(); }, s);
    await page.waitForFunction(
      () => ['aim', 'done'].includes(window.__curling.state().phase), null, { timeout: 30000 });
  }
  await page.waitForFunction(
    () => window.__curling.state().screen === 'complete', null, { timeout: 10000 });
  const done = await page.evaluate(() => window.__curling.state());
  check('end complete, red counted >= target 2', done.score.red >= 2, JSON.stringify(done.score));
  check('next end unlocked', done.unlocked >= 2);
  await page.waitForTimeout(2600); // stamp-in settles (slow headless compositor)
  check('result card docked right, stamp clear of text', await page.evaluate(() => {
    const card = document.getElementById('complete-card').getBoundingClientRect();
    const stamp = document.getElementById('complete-stamp').getBoundingClientRect();
    const text = document.getElementById('complete-text').getBoundingClientRect();
    const overlap = !(stamp.right < text.left || stamp.left > text.right
      || stamp.bottom < text.top || stamp.top > text.bottom);
    return card.left > innerWidth * 0.45 && !overlap;
  }));
  await shot(path.join(SHOTS, 'complete-1280x720.png'));
  // Fail state capture: a hog-line stone, named and taken off.
  await goto('?level=1&unlock=1');
  await page.evaluate(() => {
    window.__curling.setShot({ aim: 0, power: 6, spin: 1 });
    window.__curling.release();
  });
  await page.waitForFunction(
    () => window.__curling.state().phase === 'aim', null, { timeout: 30000 });
  check('hog stone taken off, fail state named', await page.evaluate(() =>
    window.__curling.state().thrown === 1
    && !document.getElementById('toast').classList.contains('hidden')));
  await shot(path.join(SHOTS, 'fail-1280x720.png'));
  // Performance evidence: draw-call budget (headless SwiftShader fps
  // is software rasterisation, not a player GPU signal).
  const drawCalls = await page.evaluate(() => window.__curling.state().drawCalls);
  check('draw calls within budget (<1100)', drawCalls > 0 && drawCalls < 1100, drawCalls);

  // Deep link to End III + pause/settings accessibility toggles.
  await goto('?level=3&unlock=1');
  check('deep link ?level=3', await page.evaluate(() =>
    window.__curling.state().levelIndex === 2
    && window.__curling.state().screen === 'playing'));
  await page.keyboard.press('p');
  check('pause overlay', await page.evaluate(() =>
    window.__curling.state().overlay === 'pause' && window.__curling.state().paused));
  await page.keyboard.press('p');
  await page.evaluate(() => window.__curling.showOverlay('settings'));
  await page.evaluate(() => {
    const flash = document.getElementById('set-flash');
    flash.checked = true; flash.dispatchEvent(new Event('change'));
    const shake = document.getElementById('set-shake');
    shake.value = 0; shake.dispatchEvent(new Event('input'));
  });
  check('accessibility toggles apply (flash on, shake 0)', await page.evaluate(() => {
    const s = window.__curling.state().settings;
    return s.flash === true && s.shake === 0;
  }));
  await page.evaluate(() => window.__curling.showOverlay(null));
  await shot(path.join(SHOTS, 'end3-1280x720.png'));
  await goto('?level=6&unlock=1');
  check('deep link ?level=6 (The Double, target 3)', await page.evaluate(() =>
    window.__curling.state().levelIndex === 5
    && document.getElementById('plaque-target').textContent === '3'));
  await page.waitForTimeout(700);
  await shot(path.join(SHOTS, 'end6-1280x720.png'));
  await goto('?level=8&unlock=1');
  check('deep link ?level=8 (The Crowd, Pine Hollow, target 3)', await page.evaluate(() =>
    window.__curling.state().levelIndex === 7
    && document.getElementById('plaque-target').textContent === '3'
    && document.getElementById('plaque-sub').textContent.includes('Pine Hollow')));
  await page.waitForTimeout(700);
  await shot(path.join(SHOTS, 'end8-1280x720.png'));
  await goto('?level=12&unlock=1');
  check('deep link ?level=12 (Last Stone, Night Floodlit, target 3)', await page.evaluate(() =>
    window.__curling.state().levelIndex === 11
    && document.getElementById('plaque-target').textContent === '3'
    && document.getElementById('plaque-sub').textContent.includes('Night Floodlit')));
  await page.waitForTimeout(900);
  await shot(path.join(SHOTS, 'end12-1280x720.png'));
  // M4: frost field end — frost visible in state, live sweeping spends
  // stamina and carries the stone through the white.
  await goto('?level=11&unlock=1');
  check('deep link ?level=11 (The Frost Field, frost band)', await page.evaluate(() => {
    const st = window.__curling.state();
    return st.levelIndex === 10 && st.frost === 10 && st.stamina === 6
      && document.getElementById('chip-frost').textContent.includes('Frost ×10');
  }));
  await page.waitForTimeout(700);
  await shot(path.join(SHOTS, 'end11-1280x720.png'));
  await page.evaluate(() => {
    window.__curling.setShot({ aim: -4, power: 25, spin: 1 });
    window.__curling.release();
  });
  await waitPhase(page, 'sliding', 5000);
  await page.waitForTimeout(1900); // sim t ~= 2.5 at 1.3x animation
  await page.keyboard.press('s');
  check('sweep spends stamina, brooms out', await page.evaluate(() => {
    const st = window.__curling.state();
    return st.stamina === 5 && st.sweeping;
  }));
  await shot(path.join(SHOTS, 'sweeping-1280x720.png'));
  await page.waitForTimeout(1400); // sim t ~= 4.3
  await page.keyboard.press('s');
  await waitPhase(page, 'aim');
  const swept = await page.evaluate(() => window.__curling.state());
  check('swept stone carried through frost into the house',
    swept.stamina === 4 && swept.score.red >= 1, JSON.stringify(swept.score));
  await goto('?level=12&unlock=1');
  await page.keyboard.press('w');
  await page.keyboard.press('w');
  check('light stone chosen for Last Stone', await page.evaluate(() =>
    window.__curling.state().weight === 'light'));
  check('no console errors (1280x720)', errors.length === 0, errors.join(' | '));
} finally {
  await close();
}

// Size sweep: gameplay must not clip at ultrawide or portrait.
for (const [w, h] of [[2560, 1080], [1080, 2340]]) {
  const s = await launchGame({ width: w, height: h });
  try {
    await s.goto('?level=2&unlock=1');
    await s.page.waitForTimeout(700);
    const ok = await s.page.evaluate(() => {
      const c = document.getElementById('controls').getBoundingClientRect();
      const plaque = document.getElementById('plaque').getBoundingClientRect();
      return c.left >= -2 && c.right <= innerWidth + 2 && c.bottom <= innerHeight + 2
        && plaque.left >= 0 && plaque.top >= 0;
    });
    check(`controls + plaque inside ${w}x${h}`, ok);
    await s.shot(path.join(SHOTS, `gameplay-${w}x${h}.png`));
    check(`no console errors (${w}x${h})`, s.errors.length === 0, s.errors.join(' | '));
  } finally {
    await s.close();
  }
}

process.exit(summary() ? 1 : 0);
