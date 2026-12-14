// 同一张矢量风景用于不同宽度的简报，固定随机种子让山脊与树线保持稳定。
function landscape() {
  // 新版只通过 CSS 切换，换肤时不重绘山脊。关闭动效后仍保留完整的静态景色。
  const atlas = 'html[data-edition=atlas]';
  const motion = atlas + '[data-motion=on] svg.landscape';
  const effects = `<style>
    ${atlas} svg.landscape .land-detail,
    ${atlas}[data-theme=light] svg.landscape .land-day,
    ${atlas}[data-theme=dark] svg.landscape .land-night {display:inline}
    ${atlas} svg.landscape .land-old-birds {display:none}
    ${atlas}[data-theme=dark] svg.landscape .land-mist {opacity:.42}
    ${atlas}[data-theme=dark] svg.landscape .land-sheen {opacity:.68}
    ${motion} .land-clouds {animation:land-drift 22s ease-in-out infinite alternate}
    ${motion} .land-fog {animation:land-drift 17s -12s ease-in-out infinite alternate-reverse}
    ${motion} .land-far-fog {animation:land-drift 26s -4s ease-in-out infinite alternate}
    ${motion} .land-flock {animation:land-flight 23s -9s linear infinite}
    ${motion} .land-wing {animation:land-beat 3.9s ease-in-out infinite}
    ${motion} .land-sail {animation:land-bob 5.6s ease-in-out infinite}
    ${motion} .land-ripples {animation:land-water 5s ease-in-out alternate infinite}
    ${motion} .land-ripples:nth-child(2) {animation-duration:3.5s;animation-direction:alternate-reverse}
    ${motion} .land-stars circle:nth-child(3n) {animation:land-pulse 3.8s ease-in-out infinite}
    ${motion} .land-stars circle:nth-child(3n+1) {animation:land-pulse 5.2s -2s ease-in-out infinite}
    ${motion} .land-stars path {animation:land-pulse 4.5s -3s ease-in-out infinite}
    ${motion} .land-shooting {animation:land-streak 18s -2s linear infinite}
    @keyframes land-drift {from {transform:translateX(-19px)} to {transform:translateX(18px)}}
    @keyframes land-flight {
      0% {transform:translate(258px,61px);opacity:0}
      18% {opacity:.9}
      52% {transform:translate(339px,42px)}
      85% {opacity:.86}
      100% {transform:translate(414px,50px);opacity:0}
    }
    @keyframes land-beat {
      0%,44%,100% {transform:scaleY(.68)}
      55%,82% {transform:scaleY(1)}
      69%,93% {transform:scaleY(-.48)}
    }
    @keyframes land-bob {
      0%,100% {transform:translateY(.6px) rotate(-1deg)}
      50% {transform:translateY(-1.3px) rotate(1.4deg)}
    }
    @keyframes land-water {from {transform:translateX(-4px);opacity:.38} to {transform:translateX(4px);opacity:1}}
    @keyframes land-pulse {0%,100% {opacity:.28} 50% {opacity:1}}
    @keyframes land-streak {
      0%,76% {opacity:0;transform:translate(0,0)}
      77.6% {opacity:.95}
      81%,100% {opacity:0;transform:translate(-93px,43px)}
    }
  </style>`;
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
  // 使用原图随机序列之后的值，确保经典版的林线、倒影、星点逐次一致。
  const waterline = 'M0 187H540L355 202l114 4-50 7 100 17v30H0Z';
  const sheen = Array.from({length:2},()=>{
    let d = '';
    for (let i=0; i<21; i++) {
      const y = random()*42, x = 438-y*.62+(random()-.5)*(22+y*1.4);
      d += `M${x|0} ${(190+y)|0}h${(2+random()*(6+y*.32))|0}`;
    }
    return `<path class="land-ripples" d="${d}"/>`;
  }).join('');
  const mist = (far) => `<g class="land-detail land-mist" display="none">
    <g class="${far ? 'land-far-fog' : 'land-fog'}" fill="url(#land-vapor)">
      ${far ? '<ellipse cx="375" cy="125" rx="166" ry="20"/><ellipse cx="473" cy="114" rx="141" ry="7"/>' :
        '<ellipse cx="393" cy="173" rx="202" ry="13"/><ellipse cx="322" cy="164" rx="119" ry="6"/>'}
    </g>
  </g>`;
  return `<svg class="landscape" aria-hidden="true" viewBox="0 0 560 260" preserveAspectRatio="none">
    ${effects}
    <defs>
      <clipPath id="land-shore"><path d="${waterline}"/></clipPath>
      <radialGradient id="land-vapor">
        <stop stop-color="var(--paper)" stop-opacity=".6"/>
        <stop offset="1" stop-color="var(--paper)" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="land-tail">
        <stop stop-color="var(--sun)"/><stop offset="1" stop-color="var(--sun)" stop-opacity="0"/>
      </linearGradient>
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
    <g class="starlight land-stars" fill="#e2f1ff">${stars}
      <path d="m338 32 1.3 5 4.7 1-4.7 1-1.3 5-1.3-5-4.7-1 4.7-1zM511 47l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z"/>
    </g>
    <g class="land-night" display="none">
      <g class="land-shooting" opacity="0">
        <path d="M372 14l46-21-44 22Z" fill="url(#land-tail)"/>
        <circle cx="373" cy="14" r="1.4" fill="var(--sun)"/>
      </g>
      <circle cx="444" cy="64" r="39" fill="none" stroke="var(--sun)" opacity=".18"/>
      <circle cx="444" cy="64" r="33" fill="url(#glow)" opacity=".52"/>
    </g>
    <circle cx="444" cy="64" r="92" fill="url(#glow)" opacity=".55"/>
    <circle class="land-day" display="none" cx="444" cy="64" r="43" fill="none" stroke="var(--sun)" opacity=".55"/>
    <circle class="daylight" cx="444" cy="64" r="36" fill="var(--sun)"/>
    <path class="starlight" fill="var(--sun)" d="M453 35a29 29 0 1 0 21 38 26 26 0 0 1-21-38Z"/>
    <g class="daylight land-clouds" fill="#fff" opacity=".44">
      <path d="M364 48q5-5 14-4 10-13 22 0 9-3 15 2 9 0 12 2Z"/>
      <path d="M470 69q7-5 16-4 6-9 16-5 8-10 22 3 13-2 17 6Z"/>
    </g>
    <g class="daylight land-old-birds" fill="none" stroke="var(--bird)" stroke-width="1.6" stroke-linecap="round">
      <path d="M290 51q7-1 10 5 2-8 11-10m-45 17q6-1 8 3 2-5 7-6m42-25q4-1 7 3 1-5 5-6"/>
    </g>
    <g class="land-day" display="none" fill="var(--bird)">
      <g class="land-flock" transform="translate(334 45)">
        ${[[0,0,1],[-29,10,.7],[18,-13,.56]].map(([x,y,s],i)=>`
          <g transform="translate(${x} ${y}) scale(${s})">
            <path class="land-wing" style="animation-delay:-${i*1.3}s" d="M0 2Q-4-4-13-4Q-6-6 0-1Q5-8 13-7Q6-5 0 2"/>
          </g>`).join('')}
      </g>
    </g>
    ${layers.map((r,i)=>`<g fill="var(--ridge${i+1})">${r}</g>${i===1||i===2 ? mist(i===1) : ''}`).join('')}
    <path fill="url(#lake)" d="${waterline}"/>
    <path d="${reflection}" stroke="var(--horizon)" stroke-opacity=".55"/>
    <g class="land-detail land-sheen" display="none" clip-path="url(#land-shore)" stroke="var(--sun)" stroke-width="1.3" stroke-linecap="round">${sheen}</g>
    <g transform="translate(368 211)" stroke-linejoin="round"><g class="land-sail">
      <path fill="var(--ridge5)" d="m-15 0 31-1-6 5h-19Z"/>
      <path fill="var(--sun)" d="M0-26-12-2H0Zm3 6L13-3H3Z"/>
      <path stroke="var(--ridge5)" d="M1 0v-28"/>
      <path stroke="var(--horizon)" opacity=".8" d="M-17 6h37m-29 3H9m-14 3h17m-22 3H0"/>
    </g></g>
    <g fill="var(--ridge5)">${near}</g>
    <path fill="url(#mist)" d="M0 0h560v260H0z"/>
  </svg>`;
}
const panorama = landscape();

export { panorama };
