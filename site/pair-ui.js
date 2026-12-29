// Shared by the two pages. A local deadline is only a countdown display.
// The service checks its own deadline on every change, including acceptance.
export function countdown(onExpire){
  const control=new AbortController(),signal=control.signal;
  let until=Date.now()+180000;
  const tick=()=>{
    const left=Math.ceil((until-Date.now())/1000);
    const label=document.querySelector('[data-countdown]');
    if(label)label.textContent=Math.floor(Math.max(0,left)/60)+':'+String(Math.max(0,left)%60).padStart(2,'0');
    if(left<=0&&!signal.aborted){control.abort();onExpire()}
  };
  const timer=setInterval(tick,500);
  signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
  const set=remaining=>{
    if(Number.isFinite(remaining))until=Math.min(until,Date.now()+remaining);
    tick();
  };
  const wait=ms=>new Promise(resolve=>{
    if(signal.aborted)return resolve();
    const done=()=>{clearTimeout(id);signal.removeEventListener('abort',done);resolve()};
    const id=setTimeout(done,ms);
    signal.addEventListener('abort',done,{once:true});
  });
  async function repeat(task){
    let strikes=0;
    while(!signal.aborted){
      try{
        const value=await task({signal});
        if(signal.aborted)break;
        const note=document.querySelector('[data-reconnect]');
        if(note)note.textContent='';
        set(value.remaining);
        if(!signal.aborted)return value;
      }catch(error){
        if(signal.aborted)break;
        if(![408,500,502,503,504,520,521,522,523,524].includes(error.status))throw error;
        const note=document.querySelector('[data-reconnect]');
        if(note)note.textContent='连接暂时中断，正在重试…';
        await wait(strikes++?4000:1500);
      }
    }
    throw new DOMException('已取消','AbortError');
  }
  return {signal,cancel:()=>control.abort(),set,wait,repeat};
}
export const timePill='<span class="pair-clock" aria-label="剩余时间" role="timer" data-countdown>3:00</span>';
export function digits(code){
  if(!/^\d{6}$/.test(code))throw Error('请重新扫码。');
  return `<div class="match-code" role="img" aria-label="核对码 `+code.split('').join(' ')+`">`+
    [...code].map(n=>'<b aria-hidden="true">'+n+'</b>').join('')+'</div>';
}
export const safeMessage=error=>error instanceof Error&&!(error instanceof DOMException)&&
  /^[\u3400-\u9fff]/.test(error.message)?error.message:'配对未完成。请重新生成二维码再试。';
export const symbols={
  scan:'<path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M8 21H4a1 1 0 0 1-1-1v-4m13 5h4a1 1 0 0 0 1-1v-4M2 12h20M8 8h1m3 0h4m-8 8h6"/>',
  qr:'<path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM13 13h3v4h-3v4m7-8h1m-4 8h4v-4"/>',
  phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 6-6"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  pc:'<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v3m-5 0h10"/>'
};
export const icon=k=>'<svg class="pair-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">'+symbols[k]+'</svg>';
export const spinner='<span class="pair-wait" aria-hidden="true"><i></i><i></i><i></i></span>';
