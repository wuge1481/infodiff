// All frames stay in this tab. Only a validated invitation reaches the login UI.
export async function readCamera(video,signal){
  if(!navigator.mediaDevices?.getUserMedia)throw Error('这个浏览器不能使用相机。请用手机系统相机扫描电脑上的二维码。');
  const stopped=()=>new DOMException('已取消','AbortError');
  let stream;
  const end=()=>{
    stream?.getTracks().forEach(t=>t.stop());
    video.srcObject=null;
  };
  signal.addEventListener('abort',end,{once:true});
  try{
    if(signal.aborted)throw stopped();
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:false,
        video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}}});
    }catch{throw Error('未能启用相机。可在浏览器允许相机权限，或直接用手机系统相机扫码。')}
    if(signal.aborted)throw stopped();
    video.srcObject=stream;
    await video.play();
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    let detector;
    if('BarcodeDetector' in globalThis)try{
      if((await BarcodeDetector.getSupportedFormats()).includes('qr_code'))detector=new BarcodeDetector({formats:['qr_code']});
    }catch{ /* use bundled decoder */ }
    let tries=0;
    while(!signal.aborted){
      const w=video.videoWidth,h=video.videoHeight,dim=Math.min(w,h);
      if(dim&&video.readyState>=2){
        const size=Math.min(dim,800);
        if(canvas.width!==size||canvas.height!==size)canvas.width=canvas.height=size;
        ctx.drawImage(video,(w-dim)/2,(h-dim)/2,dim,dim,0,0,size,size);
        if(detector){
          try{
            const results=await detector.detect(canvas);
            if(results[0]?.rawValue)return results[0].rawValue;
          }catch{detector=null}
        }
        if(!detector||++tries%6===0){
          if(!globalThis.jsQR)await import('./vendor/qr-read.js?v=52');
          const pixels=ctx.getImageData(0,0,size,size);
          const qr=globalThis.jsQR(pixels.data,size,size,{inversionAttempts:'dontInvert'});
          if(qr?.data)return qr.data;
        }
      }
      await new Promise(resolve=>setTimeout(resolve,185));
    }
    throw stopped();
  }finally{signal.removeEventListener('abort',end);end()}
}
