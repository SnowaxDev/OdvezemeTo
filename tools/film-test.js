const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2], w = +process.argv[3] || 1440;
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + process.cwd() + '/site/index.html', { waitUntil: 'networkidle' }).catch(() => {});
  await p.locator('.film__frame').scrollIntoViewIfNeeded();
  await p.waitForTimeout(5000);
  const s1 = await p.evaluate(() => { const v = document.querySelector('.film__video'); return { t: +v.currentTime.toFixed(2), paused: v.paused, src: v.currentSrc.split('/').pop(), muted: v.muted }; });
  await p.locator('.film').screenshot({ path: out + '-film.png' });
  await p.click('[data-film-sound]'); await p.waitForTimeout(1500);
  const s2 = await p.evaluate(() => { const v = document.querySelector('.film__video'); return { t: +v.currentTime.toFixed(2), paused: v.paused, src: v.currentSrc.split('/').pop(), muted: v.muted }; });
  console.log('autoplay', JSON.stringify(s1), '| sound', JSON.stringify(s2), '| btn', await p.locator('[data-film-sound]').textContent());
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
