import {encode} from './encode.js';
self.onmessage=({data})=>{
  try{
    const {bytes,review}=encode(data);
    self.postMessage({bytes,review},[bytes.buffer]);
  }catch(error){
    self.postMessage({failure:error?.message==='MPP_SIZE'?'size':'verification'});
  }
};
