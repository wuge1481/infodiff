// The public Pages gateway is pinned to the official site. Forks default to local profiles.
// No query parameter, preference, imported backup or AI endpoint can redirect an account request.
export const cloudOrigin='https://infodiff-sync.pages.dev';
const here=globalThis.location;
export const endpoint=here?.protocol==='http:'&&here.hostname==='127.0.0.1'&&here.port==='8794'
  ?here.origin:here?.origin==='https://wuge1481.github.io'&&here.pathname.startsWith('/infodiff/')?cloudOrigin:'';
