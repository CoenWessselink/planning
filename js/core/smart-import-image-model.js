/* OCR layout proposals and source geometry only. Text is never executable. */
(function(root){
  'use strict';
  const M=()=>root.CWSSmartImportModel;
  const limits=Object.freeze({fileBytes:12*1024*1024,pixels:20000000,images:10,words:50000,columns:256});
  function point(matrix,x,y){const d=matrix[6]*x+matrix[7]*y+matrix[8];if(!Number.isFinite(d)||Math.abs(d)<1e-10)throw Error('IMAGE_GEOMETRY');return {x:(matrix[0]*x+matrix[1]*y+matrix[2])/d,y:(matrix[3]*x+matrix[4]*y+matrix[5])/d};}
  function invert(m){
    const [a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,det=a*A+b*B+c*C;
    if(!Number.isFinite(det)||Math.abs(det)<1e-10)throw Error('IMAGE_GEOMETRY');
    return [A,c*h-b*i,b*f-c*e,B,a*i-c*g,c*d-a*f,C,b*g-a*h,a*e-b*d].map(v=>v/det);
  }
  function quadrilateral(points){
    if(!Array.isArray(points)||points.length!==4||points.some(p=>!Number.isFinite(p?.x)||!Number.isFinite(p?.y)))throw Error('IMAGE_GEOMETRY');
    for(let n=0;n<4;n++){const a=points[n],b=points[(n+1)%4],c=points[(n+2)%4];if((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)<=1e-5)throw Error('IMAGE_GEOMETRY');}
    const [p0,p1,p2,p3]=points,dx1=p1.x-p2.x,dx2=p3.x-p2.x,dy1=p1.y-p2.y,dy2=p3.y-p2.y,dx3=p0.x-p1.x+p2.x-p3.x,dy3=p0.y-p1.y+p2.y-p3.y;
    let g=0,h=0;if(Math.abs(dx3)+Math.abs(dy3)>1e-8){const d=dx1*dy2-dx2*dy1;if(Math.abs(d)<1e-10)throw Error('IMAGE_GEOMETRY');g=(dx3*dy2-dx2*dy3)/d;h=(dx1*dy3-dx3*dy1)/d;}
    const matrix=[p1.x-p0.x+g*p1.x,p3.x-p0.x+h*p3.x,p0.x,p1.y-p0.y+g*p1.y,p3.y-p0.y+h*p3.y,p0.y,g,h,1];invert(matrix);return matrix;
  }
  function mapBox(box,map){const points=[[box.x0,box.y0],[box.x1,box.y0],[box.x1,box.y1],[box.x0,box.y1]].map(([x,y])=>map(x,y));return {x0:Math.min(...points.map(p=>p.x)),y0:Math.min(...points.map(p=>p.y)),x1:Math.max(...points.map(p=>p.x)),y1:Math.max(...points.map(p=>p.y))};}
  function bounds(words){return {x0:Math.min(...words.map(w=>w.bbox.x0)),y0:Math.min(...words.map(w=>w.bbox.y0)),x1:Math.max(...words.map(w=>w.bbox.x1)),y1:Math.max(...words.map(w=>w.bbox.y1))};}
  function median(values){const a=[...values].sort((x,y)=>x-y);return a[Math.floor(a.length/2)]||1;}
  function lines(words){
    const result=[];
    for(const word of words.slice().sort((a,b)=>((a.bbox.y0+a.bbox.y1)-(b.bbox.y0+b.bbox.y1))||a.bbox.x0-b.bbox.x0)){
      const center=(word.bbox.y0+word.bbox.y1)/2,height=word.bbox.y1-word.bbox.y0;
      const last=result.at(-1);if(last&&Math.abs(center-last.center)<Math.max(height,last.height)*.55){last.words.push(word);last.center=(last.center*(last.words.length-1)+center)/last.words.length;last.height=Math.max(last.height,height);}else result.push({center,height,words:[word]});
    }
    return result.map(line=>({...line,words:line.words.sort((a,b)=>a.bbox.x0-b.bbox.x0)}));
  }
  function segments(line){
    const groups=[],gap=Math.max(9,median(line.words.map(w=>w.bbox.y1-w.bbox.y0))*1.25);
    for(const word of line.words){const last=groups.at(-1);if(last&&word.bbox.x0-last.at(-1).bbox.x1<gap)last.push(word);else groups.push([word]);}
    return groups.map(words=>({text:words.map(w=>w.text).join(' '),bbox:bounds(words),words}));
  }
  function fromWords(input,{width,height,imageId,fileName='Afbeelding',sourceMap=(x,y)=>({x,y}),handwriting=false,reviewAll=false}={}){
    if(!Array.isArray(input)||input.length>limits.words||!Number.isFinite(width)||!Number.isFinite(height)||width*height>limits.pixels)throw Error('IMAGE_LIMIT');
    const words=input.filter(w=>typeof w?.text==='string'&&w.text.trim()).map(w=>({text:w.text.trim().slice(0,1000),confidence:Number.isFinite(w.confidence)?w.confidence:0,bbox:w.bbox}));
    if(words.some(w=>!w.bbox||Object.values(w.bbox).some(v=>!Number.isFinite(v))||w.bbox.x0<0||w.bbox.y0<0||w.bbox.x1>width||w.bbox.y1>height||w.bbox.x1<=w.bbox.x0||w.bbox.y1<=w.bbox.y0))throw Error('IMAGE_GEOMETRY');
    if(!words.length)throw Error('IMAGE_NO_TEXT');
    const grouped=lines(words),sourceRows=grouped.map((line,i)=>({rowNo:i+1,values:segments(line).map(s=>s.text)}));
    const recognition=M().recognize({name:fileName,rows:sourceRows});
    const headerIndex=Math.max(0,grouped.findIndex((_,i)=>i+1===recognition.headerRow)),header=segments(grouped[headerIndex]);
    if(header.length>limits.columns||header.length*grouped.length>500000)throw Error('IMAGE_LIMIT');
    const boundaries=[0,...header.slice(1).map((right,i)=>(header[i].bbox.x1+right.bbox.x0)/2),width];
    const rows=grouped.map((line,index)=>{
      const cells=Array.from({length:header.length},()=>[]);
      for(const word of line.words){const center=(word.bbox.x0+word.bbox.x1)/2;let col=boundaries.findIndex((end,i)=>i>0&&center<end)-1;if(col<0)col=header.length-1;cells[col].push(word);}
      const values=cells.map(cell=>cell.map(w=>w.text).join(' ')),sourceBoxes={},ocrConfidence={};
      cells.forEach((cell,column)=>{if(!cell.length)return;sourceBoxes[column]=mapBox(bounds(cell),sourceMap);const length=cell.reduce((n,w)=>n+w.text.length,0);ocrConfidence[column]=cell.reduce((n,w)=>n+w.confidence*w.text.length,0)/length;});
      const ocrReviewRequired=values.flatMap((value,column)=>value&&(handwriting||reviewAll||/^[0-9OIlSB., /:+-]+$/.test(value)&&/[OIlSB]/.test(value)||cells[column].some(word=>word.bbox.y1-word.bbox.y0<12||word.bbox.x0<2||word.bbox.y0<2||word.bbox.x1>width-2||word.bbox.y1>height-2))?[column]:[]);
      return {rowNo:index+1,values,imageId,sourceBoxes,ocrConfidence,ocrReviewed:[],ocrReviewRequired};
    });
    const imageLayout={width,height,columns:boundaries.slice(0,-1).map((x0,column)=>({column,x0,x1:boundaries[column+1]})),rows:grouped.map((line,index)=>{const half=Math.max(8,line.height*.8);return {rowNo:index+1,y0:Math.max(0,line.center-half,index?(grouped[index-1].center+line.center)/2:0),y1:Math.min(height,line.center+half,index<grouped.length-1?(line.center+grouped[index+1].center)/2:height)};})};
    return {name:fileName,sourceType:'image',sourceFile:fileName,imageId,width,height,rows,handwriting,imageLayout,headerRow:headerIndex+1,styleCells:[],warnings:[...(recognition.score<1.5?['OCR_STRUCTURE_REVIEW']:[]),...(rows.some(r=>Object.values(r.ocrConfidence).some(c=>c<75)||r.ocrReviewRequired.length)?['OCR_UNCERTAIN']:[]),...(median(words.map(w=>w.bbox.y1-w.bbox.y0))<12?['OCR_SMALL_TEXT']:[]),...(words.some(w=>w.bbox.x0<2||w.bbox.y0<2||w.bbox.x1>width-2||w.bbox.y1>height-2)?['OCR_CROPPED_TEXT']:[])]};
  }

  // Advisory image signals, never a promise that a picture is readable. OCR
  // confidence and the source review remain necessary after these checks.
  function quality(pixels,width,height){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>limits.pixels||pixels?.length!==width*height*4)throw Error('IMAGE_INVALID');
    const grey=new Float32Array(width*height);let sum=0,squared=0,light=0;
    for(let i=0;i<grey.length;i++){const at=i*4,alpha=pixels[at+3]/255,value=(.2126*pixels[at]+.7152*pixels[at+1]+.0722*pixels[at+2])*alpha+255*(1-alpha);grey[i]=value;sum+=value;squared+=value*value;if(value>250)light++;}
    let edge=0,edgeSquared=0,count=0;
    for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const at=y*width+x,value=4*grey[at]-grey[at-1]-grey[at+1]-grey[at-width]-grey[at+width];edge+=value;edgeSquared+=value*value;count++;}
    const contrast=Math.sqrt(Math.max(0,squared/grey.length-(sum/grey.length)**2)),sharpness=count?Math.max(0,edgeSquared/count-(edge/count)**2):0;
    const warnings=[];if(contrast<20)warnings.push('IMAGE_LOW_CONTRAST');if(count&&sharpness<12)warnings.push('IMAGE_BLUR');if(light/grey.length>.98)warnings.push('IMAGE_MOSTLY_BLANK');
    return {contrast,sharpness,warnings};
  }
  function overlaps(sheets){
    const result=sheets.map(sheet=>({...sheet,warnings:[...(sheet.warnings||[])],rows:sheet.rows.map(row=>({...row,ocrReviewRequired:[...(row.ocrReviewRequired||[])]}))})),seen=new Map();
    for(const sheet of result)for(const row of sheet.rows){
      if(row.rowNo<=sheet.headerRow||row.values.filter(value=>String(value??'').trim()).length<2)continue;
      const key=row.values.map(value=>String(value??'').normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ')).join('\u001f');
      const previous=seen.get(key)||[];previous.push({sheet,row});seen.set(key,previous);
    }
    for(const matches of seen.values())if(matches.length>1)for(const {sheet,row}of matches){
      row.overlapSources=matches.filter(other=>other.row!==row).map(other=>({sheet:other.sheet.name,row:other.row.rowNo,imageId:other.sheet.imageId}));
      row.ocrReviewRequired=[...new Set([...row.ocrReviewRequired,...row.values.flatMap((value,column)=>String(value??'').trim()?[column]:[])])];
      if(!sheet.warnings.includes('OCR_OVERLAP_REVIEW'))sheet.warnings.push('OCR_OVERLAP_REVIEW');
    }
    return result;
  }

  // Dominant cell colors are source signals. Only the import wizard may assign
  // meanings after the user confirms the date range and every encountered color.
  function rasterColors(sheet,pixels,width,height,{sourceMap=(x,y)=>({x,y})}={}){
    const layout=sheet.imageLayout;
    if(!layout||layout.width!==width||layout.height!==height||pixels?.length!==width*height*4)throw Error('IMAGE_GEOMETRY');
    const result={...sheet,warnings:[...(sheet.warnings||[])],styleCells:[...(sheet.styleCells||[])],rows:sheet.rows.map(row=>({...row,sourceBoxes:{...row.sourceBoxes},rasterBoxes:{...row.rasterBoxes}}))},bands=new Map(layout.rows.map(band=>[band.rowNo,band]));
    for(const row of result.rows){
      if(row.rowNo<=sheet.headerRow)continue;const band=bands.get(row.rowNo);if(!band)continue;
      for(const column of layout.columns){
        const box={x0:column.x0,y0:band.y0,x1:column.x1,y1:band.y1},w=box.x1-box.x0,h=box.y1-box.y0;if(w<4||h<4)continue;
        const samples=new Map(),nx=Math.min(9,Math.floor(w)),ny=Math.min(7,Math.floor(h));let total=0;
        for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
          const px=Math.min(width-1,Math.max(0,Math.floor(box.x0+w*(.15+.7*(x+.5)/nx)))),py=Math.min(height-1,Math.max(0,Math.floor(box.y0+h*(.15+.7*(y+.5)/ny)))),at=(py*width+px)*4;
          if(pixels[at+3]<200)continue;const r=pixels[at],g=pixels[at+1],b=pixels[at+2],key=[r>>5,g>>5,b>>5].join(',');total++;
          const sample=samples.get(key)||{count:0,sum:[0,0,0],key};sample.count++;sample.sum[0]+=r;sample.sum[1]+=g;sample.sum[2]+=b;samples.set(key,sample);
        }
        const dominant=[...samples.values()].sort((a,b)=>b.count-a.count)[0];if(!dominant||!total||dominant.count/total<.65)continue;
        const actual=dominant.sum.map(value=>value/dominant.count);if(Math.min(...actual)>242&&Math.max(...actual)-Math.min(...actual)<18)continue;
        const fill='#'+dominant.key.split(',').map(value=>(Number(value)*32+16).toString(16).padStart(2,'0')).join(''),region=mapBox(box,sourceMap);
        result.styleCells.push({row:row.rowNo,column:column.column,fill,source:'image',confidence:'proposal'});
        row.rasterBoxes[column.column]=region;if(!row.sourceBoxes[column.column])row.sourceBoxes[column.column]=region;
      }
    }
    const header=sheet.rows.find(row=>row.rowNo===sheet.headerRow),dateColumns=(header?.values||[]).filter(value=>M().date(value,{year:2000,yearConfirmed:true}).value).length;
    if(result.styleCells.length)result.warnings.push('OCR_RASTER_REVIEW');else if(dateColumns>=2)result.warnings.push('OCR_RASTER_UNCERTAIN');
    result.warnings=[...new Set(result.warnings)];return result;
  }
  function imageFormat(bytes){
    const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),dv=new DataView(b.buffer,b.byteOffset,b.byteLength);
    if(b.length<16||b.length>limits.fileBytes)throw Error('IMAGE_LIMIT');
    let type,width,height;
    if(b.slice(0,8).every((v,i)=>v===[137,80,78,71,13,10,26,10][i])){if(b.length<24)throw Error('IMAGE_INVALID');type='image/png';width=dv.getUint32(16);height=dv.getUint32(20);}
    else if(b[0]===255&&b[1]===216){type='image/jpeg';let offset=2;while(offset+9<b.length){if(b[offset]!==255)throw Error('IMAGE_INVALID');const marker=b[offset+1];offset+=2;if(marker===217||marker===218)break;if(marker===255){offset--;continue;}const length=dv.getUint16(offset);if(length<2||offset+length>b.length)throw Error('IMAGE_INVALID');if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){height=dv.getUint16(offset+3);width=dv.getUint16(offset+5);break;}offset+=length;}}
    else if(String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'){
      type='image/webp';const chunk=String.fromCharCode(...b.slice(12,16));if(chunk==='VP8X'&&b.length>=30){width=1+b[24]+(b[25]<<8)+(b[26]<<16);height=1+b[27]+(b[28]<<8)+(b[29]<<16);}else if(chunk==='VP8 '&&b.length>=30){width=dv.getUint16(26,true)&16383;height=dv.getUint16(28,true)&16383;}else if(chunk==='VP8L'&&b.length>=25&&b[20]===47){width=1+((b[22]&63)<<8)+b[21];height=1+((b[24]&15)<<10)+(b[23]<<2)+(b[22]>>6);}}
    if(!type||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)throw Error('IMAGE_FORMAT');
    if(width*height>limits.pixels)throw Error('IMAGE_LIMIT');return {type,width,height};
  }
  root.CWSSmartImportImageModel=Object.freeze({limits,point,invert,quadrilateral,mapBox,fromWords,imageFormat,quality,overlaps,rasterColors});
})(typeof window==='undefined'?globalThis:window);
