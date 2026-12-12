import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.POISSON_PLAYWRIGHT_MODULE?pathToFileURL(process.env.POISSON_PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.POISSON_CHROME});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const out=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../artifacts');await mkdir(out,{recursive:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(process.env.POISSON_BASE_URL||'http://127.0.0.1:8766');
  await page.waitForFunction(()=>document.getElementById('metricMemory').textContent!=='—');
  for(const model of ['springs','resistors']){
    await page.locator('#model').selectOption(model);
    await page.locator('[data-nodes="1000000"]').click();
    await page.waitForFunction(()=>document.getElementById('metricN').textContent==='1.000.000');
    assert.match(await page.locator('#capacityHint').innerText(),/điểm mẫu/);
    await page.locator('#method').selectOption('jacobi');
    await page.locator('#slowSolve').check();await page.locator('#run').click();
    await page.waitForFunction(()=>document.getElementById('playCaption').textContent.includes('TRỰC TIẾP')&&Number(document.getElementById('currentIteration').textContent)>=2);
    await page.locator('#cancel').click();await page.waitForFunction(()=>!document.getElementById('run').disabled);
    await page.locator('#slowSolve').uncheck();
    await page.evaluate(()=>window.scrollTo(0,document.querySelector('.workspace').getBoundingClientRect().top+scrollY-12));
    await page.screenshot({path:path.join(out,`large-${model}.png`)});
    await page.locator('[data-tab="system"]').click();await page.locator('#rowIndex').fill('500000');await page.locator('#inspectRow').click();
    await page.waitForFunction(()=>document.getElementById('rhsExplanation').textContent.includes('Hàng gốc 500000'));
    await page.locator('[data-tab="matrix"]').click();assert.match(await page.locator('#matrixStats').innerText(),/1.000.000 × 1.000.000/);
    const download=page.waitForEvent('download');await page.locator('#downloadMatrix').click();assert.match((await download).suggestedFilename(),/1000000-implicit/);
    await page.locator('[data-tab="plate"]').click();
    await page.locator('[data-nodes="100000000"]').click();
    await page.waitForFunction(()=>document.getElementById('metricN').textContent==='100.000.000');
    assert.match(await page.locator('#updateDetail').innerText(),/Phần dư kiểm toàn hệ/);
  }
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
  const report={status:'PASS',checks:['one million real unknowns on each model; live snapshots and cancel','sampled profile explicitly labeled','arbitrary original row query','matrix dimensions and implicit download use full size','100 million preview without allocating full matrix','mobile no overflow; no browser errors'],errors};
  await writeFile(path.join(out,'large-network-ui-checks.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
