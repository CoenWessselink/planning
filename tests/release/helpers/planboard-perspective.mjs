// The two visible viewpoints share one planning source. Equipment is chosen
// inside Inzetplanning through the same category filter used by planners.
export async function selectPlanningLens(frame,lens) {
  await frame.locator('[data-lens="'+(lens==='resources'?'people':lens)+'"]').click();
  if(lens!=='resources')return;
  const filters=frame.locator('.dp-filters');
  const wasOpen=await filters.isVisible();
  if(!wasOpen)await frame.locator('[data-action=filters]').click();
  await frame.locator('[data-dp=resourceType]').selectOption('');
  if(!wasOpen)await frame.locator('[data-action=filters]').click();
}
