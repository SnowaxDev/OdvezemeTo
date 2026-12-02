// screenshots at several scroll positions (real viewport, so sticky/pinned effects show)
const { chromium } = require('playwright');
(async () => {
  const [,, page, out, w, ...fr] = process.argv;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file://' + process.cwd() + '/site/' + page, { waitUntil: 'networkidle' }).catch(()=>{});
  await p.waitForTimeout(1800);
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  const stops = fr.length ? fr.map(Number) : [0, .08, .16, .24, .32, .4, .5, .6, .7, .8, .9, 1];
  let i = 0;
  for (const f of stops) {
    await p.evaluate(y => window.scrollTo(0, y), Math.round(f * (H - 900)));
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${out}-${String(i++).padStart(2,'0')}.png` });
  }
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log('H', H, 'overflowX', ov, 'errors', JSON.stringify(errs)); await b.close();
})();
