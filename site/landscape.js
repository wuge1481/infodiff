// 同一张矢量风景用于不同宽度的简报，固定随机种子让山脊与树线保持稳定。
function landscape() {
  let seed = 3527;
  const random = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;
  const ridge = (points, noise, trees = 0) => {
    let line = '', forest = '';
    function segment(x, y, u, v, rough) {
      if (u-x > 4) {
        const mid = (x+u)/2, height = (y+v)/2+(random()-.5)*rough;
        segment(x,y,mid,height,rough*.63);
        segment(mid,height,u,v,rough*.63);
      } else {
        line += ` ${x.toFixed(1)},${y.toFixed(1)}`;
        if (trees && random()>.18) {
          const h = trees*(.2+random()*.95), w = h*.18;
          forest += `M${x.toFixed(1)} ${y.toFixed(1)}l${w} ${-h} ${w} ${h+2}Z`;
        }
      }
    }
    points.slice(1).forEach((p,i)=>segment(...points[i],...p,noise));
    return `<path d="M0 265L${line} 565,${points.at(-1)[1]}V265Z${forest}"/>`;
  };
  const layers = [
    ridge([[0,142],[193,106],[240,120],[290,88],[307,92],[361,60],[386,81],[410,75],[466,96],[530,55],[565,67]],23),
    ridge([[0,174],[155,147],[255,112],[354,156],[400,121],[439,115],[503,82],[565,98]],19),
    ridge([[0,182],[111,168],[214,132],[257,144],[317,169],[349,166],[393,180],[476,145],[565,114]],13),
    ridge([[0,216],[220,194],[306,185],[376,185],[453,165],[488,147],[565,121]],13,7),
  ];
  const reflection = Array.from({length:48},()=>{
    const x = 198+random()*310, y = 191+random()*61;
    return `M${x|0} ${y|0}h${(random()*50+3)|0}`;
  }).join('');
  const near = ridge([[0,264],[310,265],[386,247],[451,221],[494,208],[557,163],[565,160]],14,22);
  const stars = Array.from({length:52},()=>{
    const x=185+random()*370, y=4+random()*100;
    return `<circle cx="${x|0}" cy="${y|0}" r="${(.4+random()*.85).toFixed(1)}"/>`;
  }).join('');
  return `<svg class="landscape" aria-hidden="true" viewBox="0 0 560 260" preserveAspectRatio="none">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="var(--sky)"/><stop offset=".63" stop-color="var(--horizon)"/>
      </linearGradient>
      <linearGradient id="lake" x2="0" y2="1">
        <stop stop-color="var(--horizon)"/><stop offset="1" stop-color="var(--ridge3)"/>
      </linearGradient>
      <radialGradient id="glow">
        <stop stop-color="var(--sun)" stop-opacity=".86"/>
        <stop offset="1" stop-color="var(--sun)" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="mist"><stop stop-color="var(--paper)"/><stop offset=".82" stop-color="var(--paper)" stop-opacity="0"/></linearGradient>
    </defs>
    <path fill="url(#sky)" d="M0 0h560v260H0z"/>
    <g class="starlight" fill="#e2f1ff">${stars}
      <path d="m338 32 1.3 5 4.7 1-4.7 1-1.3 5-1.3-5-4.7-1 4.7-1zM511 47l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z"/>
    </g>
    <circle cx="444" cy="64" r="92" fill="url(#glow)" opacity=".55"/>
    <circle class="daylight" cx="444" cy="64" r="36" fill="var(--sun)"/>
    <path class="starlight" fill="var(--sun)" d="M453 35a29 29 0 1 0 21 38 26 26 0 0 1-21-38Z"/>
    <g class="daylight" fill="#fff" opacity=".44">
      <path d="M364 48q5-5 14-4 10-13 22 0 9-3 15 2 9 0 12 2Z"/>
      <path d="M470 69q7-5 16-4 6-9 16-5 8-10 22 3 13-2 17 6Z"/>
    </g>
    <g class="daylight" fill="none" stroke="var(--bird)" stroke-width="1.6" stroke-linecap="round">
      <path d="M290 51q7-1 10 5 2-8 11-10m-45 17q6-1 8 3 2-5 7-6m42-25q4-1 7 3 1-5 5-6"/>
    </g>
    ${layers.map((r,i)=>`<g fill="var(--ridge${i+1})">${r}</g>`).join('')}
    <path fill="url(#lake)" d="M0 187H540L355 202l114 4-50 7 100 17v30H0Z"/>
    <path d="${reflection}" stroke="var(--horizon)" stroke-opacity=".55"/>
    <g transform="translate(368 211)" stroke-linejoin="round">
      <path fill="var(--ridge5)" d="m-15 0 31-1-6 5h-19Z"/>
      <path fill="var(--sun)" d="M0-26-12-2H0Zm3 6L13-3H3Z"/>
      <path stroke="var(--ridge5)" d="M1 0v-28"/>
      <path stroke="var(--horizon)" opacity=".8" d="M-17 6h37m-29 3H9m-14 3h17m-22 3H0"/>
    </g>
    <g fill="var(--ridge5)">${near}</g>
    <path fill="url(#mist)" d="M0 0h560v260H0z"/>
  </svg>`;
}
const panorama = landscape();

export { panorama };
