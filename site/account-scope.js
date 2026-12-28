// This allowlist is the only bridge between guest preferences and account data.
// In particular, service addresses, API vaults, photos and chat never enter it.
export const groups={
  study:['learn-learned','learn-saved','learn-stage','learn-quiz','learn-history','learn-days','learn-viewed','learn-recommendation'],
  library:['reader-v1','read','favs'],
  settings:['edition','theme','look','mode','desk','home','nav-pins','refresh','ai-edition','model-lab-v1']
};
export function returnPath(hash){
  if(/^#learn(?:\/(?:daily|map|paths|res|quiz|card\/[\w-]{1,80}|bank(?:\/[\w-]{1,80}(?:\/review)?)?))?$/.test(hash))return hash;
  return ['#desk','#library','#digest','#careers','#follow','#subscriptions'].includes(hash)?hash:'#desk';
}
export const fields=Object.values(groups).flat();
export const selected=name=>fields.includes(name);
let scope=null;
export const signedIn=()=>!!scope;
export function bindProfile(adapter){scope=adapter}
export const hasAccountField=name=>!!scope&&selected(name);
export const profileRead=name=>scope?.get(name)??null;
export const profileWrite=(name,value)=>!!scope&&selected(name)&&scope.set(name,value);
