(() => {
  'use strict';
  const button=document.getElementById('openDayPlanning');if(!button)return;
  const api=window.CWS||window.parent?.CWS,owner=window.parent?.CWSCompany;
  if(owner&&!owner.moduleAllowed('capaciteit-dagplanning')){button.hidden=true;return;}
  button.addEventListener('click',()=>{
    const department=document.getElementById('deptSel')?.value||'',first=document.querySelector('[data-period-start]')?.dataset.periodStart;
    api?.setUi?.(ui=>{ui.departmentPlanningDept=department;if(first)ui.departmentPlanningDate=first;ui.dayPlanningBoard={...(ui.dayPlanningBoard||{}),departmentId:department,...(first?{date:first}:{})};});
    window.parent?.Router?.loadApp('capaciteit-dagplanning');
  });
})();
