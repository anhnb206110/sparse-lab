import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.POISSON_PLAYWRIGHT_MODULE?pathToFileURL(process.env.POISSON_PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.POISSON_CHROME});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const out=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../artifacts');await mkdir(out,{recursive:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(process.env.POISSON_BASE_URL||'http://127.0.0.1:8766');
  await page.waitForFunction(()=>document.getElementById('metricMemory').textContent!=='—');
  for(const model of ['springs','resistors']){
    await page.locator('#model').selectOption(model);
    await page.waitForFunction(m=>document.getElementById('unit').textContent===(m==='springs'?'m':'V'),model);
    assert.equal(await page.locator('#gridSettings').isVisible(),false);
    assert.equal(await page.locator('#suggestOmega').isVisible(),false);
    await page.locator('#compare').click();
    await page.waitForFunction(()=>document.getElementById('jobStatus').textContent.startsWith('Đã hội tụ'),null,{timeout:30000});
    assert.equal(await page.locator('.compare-table tbody tr').count(),4);
    await page.locator('[data-result="sor"]').click();
    await page.locator('#scrub').fill(await page.locator('#scrub').getAttribute('max'));
    await page.screenshot({path:path.join(out,`network-${model}.png`),fullPage:true});
    await page.locator('[data-tab="system"]').click();
    assert.equal(await page.locator('#poissonDerivation').isVisible(),false);
    assert.equal(await page.locator('#networkDerivation').isVisible(),true);
    await page.locator('#rowIndex').fill('4');await page.locator('#inspectRow').click();
    assert.match(await page.locator('#rhsExplanation').innerText(),/Nút 4/);
    await page.locator('[data-tab="matrix"]').click();
    assert.match(await page.locator('#matrixStats').innerText(),/trọng số/);
    await page.locator('[data-tab="plate"]').click();
    await page.locator('#playMode').selectOption('nodes');await page.locator('#next').click();
    assert.match(await page.locator('#updateDetail').innerText(),/đề xuất/);
    // Change a physical parameter; old results must clear and rerun must change x.
    if(model==='springs')await page.locator('#force').fill('-10');
    else await page.locator('#voltage').fill('-10');
    await page.locator(model==='springs'?'#force':'#voltage').dispatchEvent('change');
    await page.locator('#run').click();
    await page.waitForFunction(()=>document.getElementById('jobStatus').textContent.startsWith('Đã hội tụ'));
    assert.ok(Number((await page.locator('#nodeValue').innerText()).replace(',','.'))<0);
  }
  // Live physical model, pacing and cancel, not just final playback.
  await page.locator('#slowSolve').check();await page.locator('#speed').fill('1');await page.locator('#run').click();
  await page.waitForFunction(()=>document.getElementById('playCaption').textContent.includes('TRỰC TIẾP'));
  await page.locator('#cancel').click();await page.waitForFunction(()=>!document.getElementById('run').disabled);
  await page.locator('#slowSolve').uncheck();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:path.join(out,'network-mobile.png'),fullPage:true});
  await page.locator('#model').selectOption('poisson');
  await page.waitForFunction(()=>document.getElementById('unit').textContent==='°C');
  assert.equal(await page.locator('#gridSettings').isVisible(),true);
  assert.equal(await page.locator('#poissonDerivation').evaluate(e=>e.classList.contains('hidden')),false);
  assert.deepEqual(errors,[]);
  const report={status:'PASS',checks:['both network selectors and physical controls','four methods converge on both models','physical parameter changes affect solution sign','real network diagrams, equations, weighted CSR and node trace','live pacing and cancellation','mobile no horizontal overflow','Poisson model restored'],errors};
  await writeFile(path.join(out,'network-ui-checks.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
