import {expect} from '@playwright/test';

function isoWeek(date){
  const d=new Date(date);
  d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
  const week=Math.ceil(((d-Date.UTC(d.getUTCFullYear(),0,1))/86400000+1)/7);
  return 'W'+String(week).padStart(2,'0');
}

// A date-only expectation cannot detect a long label cut off at the page edge.
// Measure the actual SVG in calendar days, including the selected task dates.
export async function expectPrintBounds(preview,first,last){
  const svg=preview.locator('svg[data-chart-width]');
  await expect(svg).toHaveCount(1);
  const bounds=()=>svg.evaluate(node=>{
    const {rangeStart,rangeEnd,chartX,chartWidth}=node.dataset;
    const dayWidth=Number(chartWidth)/((Date.parse(rangeEnd)-Date.parse(rangeStart))/86400000+1);
    const start=Number(chartX),end=start+Number(chartWidth);
    const bars=Array.from(node.querySelectorAll('[data-task-bar]'),bar=>bar.getBBox());
    const labels=Array.from(node.querySelectorAll('text[data-full-label]'));
    const extent=boxes=>[Math.min(...boxes.map(b=>b.x)),Math.max(...boxes.map(b=>b.x+b.width))];
    const [barLeft,barRight]=extent(bars);
    const [left,right]=extent([...bars,...labels.map(n=>n.getBBox())]);
    const date=at=>new Date(Date.parse(rangeStart)+Math.round((at-start)/dayWidth)*86400000).toISOString().slice(0,10);
    return {rangeStart,rangeEnd,first:date(barLeft),last:date(barRight-dayWidth),
      left:(left-start)/dayWidth,right:(end-right)/dayWidth,dayWidth,
      shortened:labels.filter(n=>n.textContent!==n.dataset.fullLabel).map(n=>n.dataset.fullLabel)};
  });
  await expect.poll(bounds).toMatchObject({first,last});
  const result=await bounds();
  expect(result.shortened).toEqual([]);
  for(const days of [result.left,result.right]){
    expect(days).toBeGreaterThanOrEqual(7-.02);
    // Whole-day rounding plus an allowance for the ink beyond a glyph's advance.
    expect(days).toBeLessThan(8.02+1.6/result.dayWidth);
  }
  if(await preview.locator('[data-print-calendar=week]').count()){
    await expect(preview.locator('[data-print-calendar=week]').first()).toHaveText(isoWeek(result.rangeStart));
    await expect(preview.locator('[data-print-calendar=week]').last()).toHaveText(isoWeek(result.rangeEnd));
  }
  return [result.rangeStart,result.rangeEnd].map(d=>d.split('-').reverse().join('-')).join(' t/m ');
}
