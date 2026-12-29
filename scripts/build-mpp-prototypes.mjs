/**
 * Generate synthetic MPP14 record prototypes from zero-filled buffers.
 * Rebuild with node scripts/build-mpp-prototypes.mjs.
 * No external project, OLE stream or saved document is an input.
 */
import {writeFileSync} from 'node:fs';
import * as M from '../assets/export-mpp/0.4.3/index.js';
const container = new M.Storage();
const bytes = n => Buffer.alloc(n);
const cat = parts => Buffer.concat(parts);
const u32 = n => {const a=bytes(4);a.writeUInt32LE(n>>>0);return a;};
const u16 = n => {const a=bytes(2);a.writeUInt16LE(n);return a;};
const words = (...xs) => cat(xs.map(u32));
const ascii = s => cat([u32(s.length+1),Buffer.from(s+'\0','ascii')]);
const project = M.PRJ;
const NA = 0xffffffff;
const day = M.encodeTimestamp(new Date(Date.UTC(2000,0,3,8)));
const props = new Map();
const put = (id, value, type=0) => { props.set(id,value); M.propsTypes.set(id,type); };
const bag = (map=new Map()) => M.buildProps(words(0x14d6c,0x14d6c,0x10000,0),map,[...map.keys()]);
container.set('\x01CompObj',cat([words(0xfffe0001,0xa03,NA),M.PROJECT_CLSID,
  ascii('Microsoft.Project 14.0'),ascii('MSProject.MPP14'),ascii('MSProject.Project.9'),
  words(0x71b239f4,0,0,0)]));
// MS-OLEPS sections with a single PID_CODEPAGE (VT_I2). Both are empty of
// document metadata. The FMTIDs identify the two standard OLE property sets.
function emptyProperties(fmtid) {
  return cat([u16(0xfffe),u16(0),u32(0),bytes(16),u32(1),
    Buffer.from(fmtid,'hex'),u32(48),words(24,1,1,16,2),u16(1252),u16(0)]);
}
container.set('\x05SummaryInformation',emptyProperties('e0859ff2f94f6810ab9108002b27b3d9'));
container.set('\x05DocumentSummaryInformation',emptyProperties('02d5cdd59c2e1b10939708002b2cf9ae'));
container.set('Props14',bag());
container.storage('   214'); // No saved application views, caches, or document history.

// 28-byte runtime field descriptors. The numeric IDs and offsets are file
// format constants, not file data. Categories refer to typed MPP14 columns.
const I=3,S=2,D=19,C=101,U=102,G=72,X=5,V=8,R=29,F=100;
const width = {2:2,3:4,5:8,8:512,19:4,29:0,72:16,100:2,101:8,102:8};
const fieldMaps = {};
function fields(name,key,hi,spec) {
  let slot=0;
  const list=[];
  const data = spec.map(([id,at,kind,bit=0],idx) => {
    const b=bytes(28), flag=kind===F, fixed=at>=0;
    b.writeUInt32LE(flag?2**bit:0,0);
    b.writeUInt16LE(fixed?at:65535,4);
    if(!fixed&&!flag)b.writeUInt16LE(512+(++slot),6);
    b.writeUInt32LE(fixed?10:flag?18:4,8);
    b.writeUInt32LE(hi*65536 + id,12);
    b.writeUInt32LE(fixed?40:flag?32:202,16);
    b.writeUInt16LE(kind,20);
    b.writeUInt16LE(width[kind],22);
    b.writeUInt32LE(bit,24);
    list.push({id,idx,fixed});
    return b;
  });
  fieldMaps[name]=list;
  put(key,cat(data));
}
const flags = ids=> ids.map((id,i)=>[id,-1,F,i%16]);
const strings = ids=>ids.map(id=>[id,-1,V]);
fields('Task',M.PROPS_TASK_FIELD_MAP,M.TASK_FIELD_HI,[
  [86,0,I],[23,4,I],
  // In the v14 layout milestone is bit 5, summary bit 10, effort driven bit 28.
  ...flags([159,247,98,24,19,34,133,479,92,131,158,455,71,386,194,399,453,82,456,388,436,109,376,129,204,232,132,222,223,381,210,211,212,382,199,231,246,377,378,252,253,379,380,396]),
  [38,8,D],[39,12,D],[100,16,D],[99,20,D],[21,24,I],[438,28,I],[439,32,I],
  [160,36,I],[249,40,S],[29,42,I],[181,46,S],[28,48,I],[31,52,I],[17,56,S],
  [20,58,I],[178,62,S],[35,64,D],[36,68,D],[41,72,D],[42,76,D],[18,80,D],
  [101,84,D],[25,88,S],[32,90,S],[33,92,S],[128,94,S],[200,96,S],[93,98,D],
  [37,106,D],[40,110,D],[387,114,D],[401,118,I],[437,122,D],
  ...[0,2,4,5,8,7,10,171,172,480].map((id,i)=>[id,126+i*8,C]),
  ...strings([16,14,...M.TEXT_IDS]),[15,-1,R],
  ...M.NUMBER_IDS.map(id=>[id,-1,X]),...M.DATE_IDS.map(id=>[id,-1,D]),
  [1143,0,G],[1145,16,X],[1151,24,G],[1173,40,S],[1250,42,I],[1255,46,D],
  [1283,50,D],[1284,54,D],[1288,58,I],[1289,62,S]
]);
fields('Rsc',M.PROPS_RESOURCE_FIELD_MAP,M.RESOURCE_FIELD_HI,[
  [27,0,I],[0,4,I],[56,16,I],[57,20,D],[58,24,D],[4,44,U],[49,180,C],
  ...strings([1,2,35]),[728,0,G],[730,16,X],[729,24,G]
]);
fields('Cons',M.PROPS_RELATION_FIELD_MAP,0x0d40,[
  [9,0,I],[6,4,I],[7,8,I],[27,0,G],[28,16,G],[29,32,G]
]);
fields('Assn',M.PROPS_ASSIGNMENT_FIELD_MAP,M.ASSIGNMENT_FIELD_HI,[
  [0,0,I],[1,4,I],[2,8,I],[20,12,D],[21,16,D],[24,20,D],[25,24,I],
  [55,28,S],[145,30,I],[80,34,S],[264,36,D],[270,44,S],[7,46,U],
  ...[8,10,11,12,26,28,29].map((id,i)=>[id,54+i*8,C]),
  [49,-1,R],[50,-1,R],[87,-1,R],[634,-1,D],[665,-1,R],[667,-1,R],
  [636,0,G],[637,16,G],[638,32,G]
]);

// New administrative rows and typed payloads. Deleted placeholders are
// required by readers which reserve the first three slots for system IDs.
const row = (a,b,uid,values=[])=>({a,b,uid,values});
const reserved = (n,size)=>Array.from({length:n},(_,i)=>({...row(words(0xffff0000+i,0,0,0),bytes(size),0),stub:true}));
const counts = new Map();
function table(name,m1,m2,hi,rows) {
  const path = project+'/TBknd'+name+'/';
  const set=(file,payload)=>container.set(path+file,payload);
  const vars=[];
  let off=0,off2=0;
  for(const r of rows){
    r.meta=bytes(m1);r.meta2=bytes(m2);
    r.meta.writeUInt32LE(off,4);r.meta2.writeUInt32LE(off2,4);
    off+=r.a.length;off2+=r.b.length;
    if(r.stub){r.meta[0]=4;continue;}
    r.meta[2]=r.values.length;
    for(const [type,payload] of r.values)vars.push({uid:r.uid,type,payload});
    for(const f of fieldMaps[name]||[]){
      if(f.fixed||r.values.some(([type])=>type===f.id)) M.setMetaBit(r.meta,r.meta2,f.idx,true);
    }
    if(name==='Task')r.meta2[8]|=4; // active, automatically scheduled
    if(name==='Cal'){r.meta[8]=r.uid===1?0x40:0x0f;r.meta2[8]=7;}
    if(name==='Cons'){r.meta[8]=0xf9;r.meta2[8]=7;}
  }
  const header=words(M.MAGIC,4,0,0);
  set('FixedMeta',M.buildFixedMeta(header,rows.map(r=>r.meta),off));
  set('Fixed2Meta',M.buildFixedMeta(header,rows.map(r=>r.meta2),off2));
  set('FixedData',cat(rows.map(r=>r.a)));
  set('Fixed2Data',cat(rows.map(r=>r.b)));
  const v=M.buildVarBlocks(words(M.MAGIC,0,0,0,0,0),vars,hi);
  set('VarMeta',v.meta);set('Var2Data',v.data);
  counts.set(name,rows.length);
  const sizeKey=M.PROPS_VAR2DATA_SIZE['TBknd'+name];
  if(sizeKey)put(sizeKey,u32(v.data.length),4);
}
const task=bytes(206);
for(const off of [16,20,72,76,80,84,118,122])task.writeUInt32LE(NA,off);
task.writeUInt16LE(500,88);
task.writeUInt16LE(7,46);
task.writeUInt16LE(7,62); // leveling delay is in days
task.writeUInt16LE(3,96); // accrue fixed costs pro rata
table('Task',47,92,M.TASK_FIELD_HI,[...reserved(3,64),row(task,bytes(64),0,[[14,M.encodeUnicode('')]])]);
const rsc=bytes(188);rsc.writeUInt32LE(2,16);rsc.writeDoubleLE(10000,44);
table('Rsc',37,50,M.RESOURCE_FIELD_HI,[...reserved(3,40),row(rsc,bytes(40),0)]);
table('Cons',10,9,0x0d40,[row(bytes(20),bytes(48),0)]);
const asn=bytes(110);asn.writeUInt32LE(1,0);asn.writeUInt32LE(1,4);
asn.writeUInt16LE(7,28);
const planned=bytes(72);planned.writeUInt16LE(1,0);planned.writeUInt16LE(32,2);planned.writeUInt32LE(44,4);
table('Assn',34,53,M.ASSIGNMENT_FIELD_HI,[row(asn,bytes(48),1,[[49,planned],[634,u32(NA)]])]);
table('Cal',10,9,0x0d40,[...reserved(4,48),
  row(words(1,NA,NA),bytes(48),1,[[1,M.encodeUnicode('Standard')]]),
  row(words(2,1,0),bytes(48),2)]);
table('OutlCode',10,10,0x0d40,[]);
for(const [i,name] of ['Task','Rsc','Cal','Assn','Cons'].entries())put(0x1000001+i,u32(counts.get(name)),4);
put(M.PROPS_PROJECT_START_DATE,day,4);
put(M.PROPS_PROJECT_FINISH_DATE,day,4);
put(M.PROPS_TITLE,M.encodeUnicode(''),0);
put(M.PROPS_DEFAULT_CALENDAR_NAME,M.encodeUnicode('Standard'),0);
put(M.PROPS_EDITED_BASE_CALENDARS,u32(0),4);
for(const [key,n] of [[37748740,1],[37748764,4800],[37748769,10200],[37748773,1],[37753743,20]])put(key,u16(n),2);
put(37748765,u32(480),4);
put(37748766,u32(2400),4);
container.set(project+'/Props',bag(props));
const data=M.writeCfb(container,M.PROJECT_CLSID);
export const seed=Buffer.from(data).toString('base64');
if(!process.argv.includes('--check')){
  writeFileSync(new URL('../assets/export-mpp/0.4.3/records.js',import.meta.url),
    '// Generated by scripts/build-mpp-prototypes.mjs from zeroed records.\nexport const records="'+seed+'";\n');
}
