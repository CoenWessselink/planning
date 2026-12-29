(() => {
 const panel=document.getElementById('serie-84');
 if(!panel)return;
 const lang=panel.lang, field=panel.querySelector('select');
 const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:1});
 function update(){
   // Integer tenths of a productive hour. One day off costs 8 x 85% = 6.8 hours.
   const hours=1360-68*Number(field.value), balance=hours-1120;
   const fill=(selector,index,tenths)=>{panel.querySelectorAll(selector)[index].textContent=fmt.format(tenths/10)};
   fill('[data-hours]',1,hours);fill('[data-hours]',3,hours+2720);
   fill('[data-spare]',1,balance);fill('[data-spare]',3,balance+480);
   const v=fmt.format(Math.abs(balance)/10), n=Math.ceil(-balance/40);
   panel.querySelector('output').textContent={
    nl:balance>=0 ? 'In week 2 houd je '+v+' uur over.' : 'In week 2 kom je '+v+' uur tekort. Maak in week 1 alvast '+n+(n===1?' kolom extra.':' kolommen extra.'),
    en:balance>=0 ? 'You have '+v+' hours to spare in week 2.' : 'Week 2 is short by '+v+' hours. Make '+n+(n===1?' extra column':' extra columns')+' in week 1.',
    de:balance>=0 ? 'In Woche 2 bleiben '+v+' Stunden frei.' : 'In Woche 2 fehlen '+v+' Stunden. Fertigen Sie in Woche 1 zusätzlich '+n+(n===1?' Stütze.':' Stützen.')
   }[lang];
 }
 panel.querySelector('.r13-control').hidden=false;
 field.addEventListener('change',update);update();
})();
