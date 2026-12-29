// This allowlist is the only bridge between guest preferences and account data.
// In particular, service addresses, API vaults, photos and chat never enter it.
export const groups={
  study:['learn-learned','learn-saved','learn-stage','learn-quiz','learn-history','learn-days','learn-viewed','learn-recommendation'],
  library:['reader-v1','read','favs'],
  settings:['edition','theme','look','mode','desk','home','nav-pins','refresh','ai-edition','model-lab-v1']
};
export function returnPath(hash){
  if(/^#learn(?:\/(?:daily|map|paths|res|quiz|card\/[\w-]{1,80}|bank(?:\/[\w-]{1,80}(?:\/review)?)?))?$/.test(hash))return hash;
  return ['#desk','#library','#steam','#digest','#careers','#follow','#subscriptions'].includes(hash)?hash:'#desk';
}
export const fields=Object.values(groups).flat();
export const selected=name=>fields.includes(name);
// Keep QR tickets separate so a v45 page cannot clear an unfamiliar ticket
// while a new offline shell is installing.
export const loginSlots=Object.freeze({owner:'infodiff-account-active',paired:'infodiff-account-paired'});
export function storedLogin(){
  for(const storage of [localStorage,sessionStorage])for(const key of Object.values(loginSlots)){
    const raw=storage.getItem(key);
    if(raw)return {storage,key,raw};
  }
  return null;
}
let scope=null;
export const signedIn=()=>!!scope;
export function bindProfile(adapter){scope=adapter}
export function syncLabel(state=scope?.status?.()){
  if(!state)return '';
  if(state.warning)return '本机未保存';
  if(!state.local)return '保存中';
  if(state.paused)return '已暂停';
  if(!state.service&&!state.file)return '本机加密';
  if(state.busy)return '同步中';
  if(state.pending)return '已存本机';
  if(state.cloudError||!state.checked)return '待核对';
  return state.file?'文件已同步':'已同步';
}
export const hasAccountField=name=>!!scope&&selected(name);
export const profileRead=name=>scope?.get(name)??null;
export const profileWrite=(name,value)=>!!scope&&selected(name)&&scope.set(name,value);
