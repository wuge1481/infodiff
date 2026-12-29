// Keep one pending fragment in memory, even if a scanner reuses the same tab
// before the module loads. Do not send it in a query or persist it anywhere.
(()=>{
  let pending='';
  function capture(){
    if(!location.hash&&!location.search)return;
    pending=location.hash?location.href:'';
    history.replaceState(null,'',location.pathname);
    window.dispatchEvent(new Event('infodiff-pair-scan'));
  }
  capture();
  if(window.top!==window.self)return;
  Object.defineProperty(window,'takeScanURL',{value(){
    const url=pending;pending='';return url;
  }});
  window.addEventListener('hashchange',capture);
})();
