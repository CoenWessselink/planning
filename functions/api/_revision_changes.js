// Revisions are immutable. The preceding saved sequence therefore identifies
// the same baseline whenever the comparison is read or the revision is resent.
function same(left,right){
  if(left===right)return true;
  if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)!==Array.isArray(right))return false;
  const keys=Object.keys(left);
  return keys.length===Object.keys(right).length&&keys.every(key=>Object.hasOwn(right,key)&&same(left[key],right[key]));
}
function changedFields(before,after,skip=[]){
  return [...new Set([...Object.keys(before),...Object.keys(after)])]
    .filter(key=>!skip.includes(key)&&!same(before[key],after[key])).sort();
}
function indexRows(rows){
  if(!Array.isArray(rows))return null;
  const result=new Map();
  for(const row of rows){
    if(!row||typeof row.id!=='string'||!row.id||result.has(row.id))return null;
    result.set(row.id,row);
  }
  return result;
}
export function revisionChanges(previous,current){
  const before=JSON.parse(previous?.snapshot_json||'{}'),after=JSON.parse(current.snapshot_json);
  const oldRows=indexRows(before.rows??[]),newRows=indexRows(after.rows??[]);
  let rows=null;
  if(oldRows&&newRows){
    const added=[],removed=[],edited=[];
    for(const [id,row] of newRows){
      if(!oldRows.has(id)){added.push(id);continue;}
      const fields=changedFields(oldRows.get(id),row);
      if(fields.length)edited.push({id,fields});
    }
    for(const id of oldRows.keys())if(!newRows.has(id))removed.push(id);
    const oldOrder=[...oldRows.keys()].filter(id=>newRows.has(id));
    const newOrder=[...newRows.keys()].filter(id=>oldRows.has(id));
    rows={added,removed,edited,reordered:!same(oldOrder,newOrder)};
  }
  return {previousId:previous?.revision_id||null,previousSequence:previous?.sequence_no||null,
    revisionId:current.revision_id,sequence:current.sequence_no,rows,
    snapshotFields:changedFields(before,after,rows?['rows']:[]),
    presentationFields:changedFields(JSON.parse(previous?.presentation_json||'{}'),JSON.parse(current.presentation_json||'{}'))};
}
