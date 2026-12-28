// This Pages project forwards only account traffic to one private Worker.
// No public Worker route, URL supplied by a client, or external fetch is used.
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
    const reject=status=>new Response(null,{status,headers});
    if(url.origin!==env.PUBLIC_ORIGIN||url.pathname!=='/v1/account'||url.search||
      !env.SITE_ORIGIN||request.headers.get('Origin')!==env.SITE_ORIGIN||
      !['OPTIONS','POST'].includes(request.method))return reject(403);
    try{return await env.PROFILES.fetch(request)}
    catch{return reject(503)}
  }
};
