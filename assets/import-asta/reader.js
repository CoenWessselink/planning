/* Asta Powerproject PP, SQLite variant. sql.js 1.17.0, local files only.
   File format references: MPXJ AstaSqliteReader and IfcOpenShell pp2ifc.
   The database is a disposable in-memory copy, and all queries use a fixed
   table and column allowlist. No database-supplied SQL or attachment paths. */
'use strict';
importScripts('./sql-wasm.js?v=1.17.0');
const fail=key=>{throw Error(key);};
async function read(data){
  if(!(data instanceof ArrayBuffer)||data.byteLength>10485760)fail('SOURCE_LIMIT');
  const response=await fetch('./sql-wasm.wasm?v=1.17.0',{credentials:'same-origin'});
  if(!response.ok)fail('load');
  const SQL=await initSqlJs({wasmBinary:await response.arrayBuffer()});
  const db=new SQL.Database(new Uint8Array(data));
  try{
    db.run('PRAGMA trusted_schema = OFF; PRAGMA query_only = ON; PRAGMA temp_store = MEMORY; PRAGMA hard_heap_limit = 67108864; PRAGMA cell_size_check = ON;');
    if(db.exec('PRAGMA trusted_schema')[0]?.values[0][0]!==0||db.exec('PRAGMA query_only')[0]?.values[0][0]!==1)fail('invalid');
    const slots=new Set(db.exec("SELECT upper(name) FROM sqlite_schema WHERE type='table' AND rootpage>0 AND upper(sql) LIKE 'CREATE TABLE %' LIMIT 2001")[0]?.values.flat());
    if(!['PROJECT_SUMMARY','TASK','BAR'].every(k=>slots.has(k)))fail('invalid');
    let chars=0;
    function rows(table,required,extra,cap=5000){
      if(!slots.has(table))return [];
      const names=new Set(db.exec('PRAGMA table_info("'+table+'")')[0]?.values.map(c=>String(c[1]).toUpperCase()));
      if(!['PROJID',...required].every(k=>names.has(k)))fail('invalid');
      const cols=required.concat(extra.filter(k=>names.has(k)));
      const stmt=db.prepare('SELECT '+cols.map(c=>'"'+c+'"').join(',')+' FROM "'+table+'" WHERE PROJID=0 LIMIT '+(cap+1));
      const out=[];
      try{
        while(stmt.step()){
          if(out.length>=cap)fail('SOURCE_LIMIT');
          const values=stmt.get(),row={};
          for(let i=0;i<cols.length;i++){
            const v=values[i];
            if(v instanceof Uint8Array)fail('invalid');
            if(typeof v==='string'){
              chars+=v.length;
              if(chars>8388608||v.length>65536)fail('SOURCE_LIMIT');
            }
            row[cols[i]]=v;
          }
          out.push(row);
        }
      }finally{stmt.free();}
      return out;
    }
    const projects=rows('PROJECT_SUMMARY',['SHORT_NAME'],['LONG_NAME','PROJECT_START','PROJECT_END'],1);
    if(projects.length!==1)fail('invalid');
    const common=['ID','BAR','NAME'],extra=['UNIQUE_TASK_ID','NATURAL_ORDER','OVERALL_PERCENT_COMPLETE'];
    return {project:projects[0],bars:rows('BAR',['ID','NAME'],['SUBPROJECT_ID','EXPANDED_TASK','NATURAL_ORDER'],10000),
      phases:rows('EXPANDED_TASK',['ID','BAR'],['NAME']),
      tasks:rows('TASK',[...common,'LINKABLE_START','LINKABLE_FINISH'],extra),
      milestones:rows('MILESTONE',common,[...extra,'GIVEN_DATE_TIME','LINKABLE_START','LINKABLE_FINISH']),
      sections:rows('TASK_COMPLETED_SECTION',['ID','TASK'],['LINKABLE_START','LINKABLE_FINISH'],20000),
      links:rows('LINK',['START_TASK','END_TASK','LINK_KIND'],['START_LAG_TIME','END_LAG_TIME'],20000)};
  }finally{db.close();}
}
self.onmessage=async({data})=>{
  try{self.postMessage(await read(data));}
  catch(e){self.postMessage({error:['load','SOURCE_LIMIT'].includes(e.message)?e.message:'invalid'});}
};
