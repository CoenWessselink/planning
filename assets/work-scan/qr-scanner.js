// Local QR decoding: no camera frames leave the browser.
let fallback;
async function localReader(){
  if(!fallback)fallback=import('./components/qr-reader/jsQR.js').then(()=>{
    if(typeof globalThis.jsQR!=='function')throw new Error('QR decoder unavailable');
    return globalThis.jsQR;
  }).catch(error=>{fallback=null;throw error;});
  return fallback;
}
export async function createQrDecoder(){
  let native=null;
  if(typeof globalThis.BarcodeDetector==='function'){
    try{
      const formats=typeof BarcodeDetector.getSupportedFormats==='function'?await BarcodeDetector.getSupportedFormats():['qr_code'];
      if(formats.includes('qr_code'))native=new BarcodeDetector({formats:['qr_code']});
    }catch{}
  }
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});
  if(!native)await localReader();
  return async source=>{
    if(native){try{const result=await native.detect(source);return result[0]?.rawValue||null;}catch{native=null;}}
    const width=source.videoWidth||source.naturalWidth||source.width,height=source.videoHeight||source.naturalHeight||source.height;
    if(!width||!height)return null;
    const ratio=Math.min(1,800/Math.max(width,height));
    canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
    context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(source,0,0,canvas.width,canvas.height);
    const pixels=context.getImageData(0,0,canvas.width,canvas.height),decode=await localReader();
    return decode(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'})?.data||null;
  };
}
