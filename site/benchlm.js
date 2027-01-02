// 单独页面只允许指定的跨站组件。让组件能加载自己的字体，本站不读取框内数据。
const categories=new Map([
  ['overall',['综合','']],['coding',['编程','coding']],['reasoning',['推理','reasoning']],
  ['math',['数学','math']],['agentic',['智能体','agentic']],['knowledge',['知识','knowledge']],
  ['multilingual',['多语言','multilingual']],['instructionFollowing',['指令遵循','instruction-following']],
  ['multimodalGrounded',['多模态理解','multimodal-grounded']]
]);
const category=document.querySelector('#category'),count=document.querySelector('#count');
const widget=document.querySelector('#widget'),status=document.querySelector('#status');
for(const [key,[name]] of categories)category.add(new Option(name,key));
function display() {
  const hash=location.hash.slice(1);
  const key=categories.has(hash)?hash:'overall';
  const [name,slug]=categories.get(key);
  category.value=key;
  document.querySelector('#original').href='https://benchlm.ai/'+slug;
  widget.replaceChildren();
  if(navigator.onLine===false){
    status.textContent='当前离线，连接网络后将重新载入。';
    return;
  }
  const url=new URL('https://benchlm.ai/embed/leaderboard');
  url.searchParams.set('rows',count.value);
  url.searchParams.set('theme','auto');
  if(key!=='overall')url.searchParams.set('category',key);
  const frame=document.createElement('iframe');
  frame.title='BenchLM · '+name+'原榜';
  frame.sandbox='allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';
  frame.referrerPolicy='no-referrer';
  frame.setAttribute('credentialless','');
  frame.height=String(134+Number(count.value)*54);
  frame.src=url.href;
  status.textContent='数据由 BenchLM 提供。';
  widget.replaceChildren(frame);
}
category.addEventListener('change',()=>{location.hash=category.value;});
count.addEventListener('change',display);
window.addEventListener('hashchange',display);
window.addEventListener('online',display);
window.addEventListener('offline',display);
display();
