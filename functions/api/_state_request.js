// Inbound gzip is a narrowly scoped raw-state transport, not a generic parser.
import {MAX_STATE_BYTES} from './_shared.js';
import {httpError,readTextBody} from './_validation.js';
export const MAX_COMPRESSED_STATE_BYTES=MAX_STATE_BYTES;
const tooLarge=()=>httpError('Request is te groot.',413,'PAYLOAD_TOO_LARGE');
const unsupported=()=>httpError('Gebruik uitsluitend identity of gzip voor een raw-state PUT.',415,'STATE_ENCODING_UNSUPPORTED');
const invalid=()=>httpError('Gecomprimeerde state is beschadigd of ongeldig.',400,'STATE_GZIP_INVALID');
export async function readStateRequestText(request,{rawMode=false}={}){
 const encoding=(request.headers.get('Content-Encoding')||'identity').trim().toLowerCase();
 if(encoding==='identity')return readTextBody(request,MAX_STATE_BYTES+128000);
 if(encoding!=='gzip'||!rawMode||request.method!=='PUT'||new URL(request.url).pathname!=='/api/state')throw unsupported();
 const declared=Number(request.headers.get('Content-Length')||0);if(declared>MAX_COMPRESSED_STATE_BYTES)throw tooLarge();
 if(!request.body)throw invalid();
 let compressedBytes=0,decodedBytes=0,reader;
 const decoder=new TextDecoder('utf-8',{fatal:true}),parts=[];
 try{
  const bounded=request.body.pipeThrough(new TransformStream({transform(chunk,controller){compressedBytes+=chunk.byteLength;if(compressedBytes>MAX_COMPRESSED_STATE_BYTES)throw tooLarge();controller.enqueue(chunk);}}));
  reader=bounded.pipeThrough(new DecompressionStream('gzip')).getReader();
  for(;;){const {value,done}=await reader.read();if(done)break;decodedBytes+=value.byteLength;if(decodedBytes>MAX_STATE_BYTES)throw tooLarge();parts.push(decoder.decode(value,{stream:true}));}
  parts.push(decoder.decode());return parts.join('');
 }catch(error){if(reader)await reader.cancel().catch(()=>{});if(error?.code==='PAYLOAD_TOO_LARGE')throw error;throw invalid();}
 finally{reader?.releaseLock();}
}
