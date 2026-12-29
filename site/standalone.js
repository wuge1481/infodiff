// Static hosts cannot set frame-ancestors in a meta element. Keep the DOM
// inert by default and never initialize a private workspace inside a frame.
if(window.self===window.top){
  document.documentElement.removeAttribute('inert');
}else{
  document.documentElement.hidden=true;
  document.addEventListener('DOMContentLoaded',()=>{
    document.body.replaceChildren(document.createTextNode('请在独立窗口中直接打开每日信息差。'));
    document.documentElement.hidden=false;
  },{once:true});
}
