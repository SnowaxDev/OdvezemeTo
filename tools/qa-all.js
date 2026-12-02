const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const out = process.argv[2];
  const pages = fs.readdirSync('site').filter(f => f.endsWith('.html')).sort();
  const b = await chromium.launch();
  for (const w of [1440, 390]) {
    for (const pg of pages) {
      const p = await b.newPage({ viewport: { width: w, height: 900 } });
      const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error' && !/ERR_FILE_NOT_FOUND.*woff|favicon/.test(m.text())) errs.push(m.text()); });
      await p.goto('file://' + process.cwd() + '/site/' + pg, { waitUntil: 'networkidle' }).catch(()=>{});
      await p.waitForTimeout(900);
      if (w === 1440) await p.screenshot({ path: `${out}/${pg.replace('.html','')}-top.png` });
      const H = await p.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < H; y += 400) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(60); }
      await p.waitForTimeout(1100);
      const r = await p.evaluate(() => ({
        ov: document.documentElement.scrollWidth - innerWidth,
        wipeOff: [...document.querySelectorAll('.wipe')].filter(e => !e.classList.contains('is-in')).map(e => e.textContent.trim().slice(0, 24)),
        revealOff: [...document.querySelectorAll('.reveal')].filter(e => !e.classList.contains('is-in')).length,
        h1: document.querySelectorAll('h1').length
      }));
      const bad = r.ov > 0 || errs.length || r.wipeOff.length || r.revealOff || r.h1 !== 1;
      console.log(`${bad ? 'FAIL' : 'ok  '} ${w} ${pg.padEnd(30)} H=${H} ov=${r.ov} wipeOff=${JSON.stringify(r.wipeOff)} revealOff=${r.revealOff} h1=${r.h1} err=${JSON.stringify(errs)}`);
      await p.close();
    }
  }
  await b.close();
})();
