const { chromium } = require('playwright');
(async () => {
  const [,, file, out, w] = process.argv;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w || 1440, height: 900 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file://' + file, { waitUntil: 'networkidle' }).catch(()=>{});
  await p.evaluate(() => document.querySelectorAll('.reveal').forEach(e => e.classList.add('is-in')));
  await p.waitForTimeout(600);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: out, fullPage: true });
  console.log('overflowX', ov, 'errors', JSON.stringify(errs));
  await b.close();
})();
