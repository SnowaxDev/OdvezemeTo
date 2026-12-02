const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2], w = +process.argv[3] || 1440;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: w, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + process.cwd() + '/site/index.html', { waitUntil: 'networkidle' }).catch(() => {});
  await p.locator('.room__stage').scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
  const gauc = p.locator('.item', { hasText: 'gauč' }); const bb = await gauc.boundingBox();
  await p.mouse.move(bb.x + bb.width/2, bb.y + bb.height/2); await p.mouse.down();
  await p.mouse.move(bb.x + bb.width/2 + 300, bb.y + bb.height/2, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(1600); await p.screenshot({ path: out + '-gravity.png' });
  await p.click('[data-room-go]'); await p.waitForTimeout(3500); await p.screenshot({ path: out + '-done.png' });
  console.log('errors', JSON.stringify(errs)); await b.close();
})();
