// 固定序列，页面刷新时星空和山脊不会跳动。
function random(seed) {
  return n => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296 * n) | 0;
}
const repeat = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join('');
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${body}</svg>`;
const group = (transform, body) => `<g transform="${transform}">${body}</g>`;
const path = (fill, d, opacity = 1) => `<path fill="${fill}" d="${d}" opacity="${opacity}"/>`;
const line = (color, d, width = 1, opacity = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`;
const disk = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const use = (id, transform) => `<use href="#${id}" transform="${transform}"/>`;
const paint = name => `url(#${name})`;
function gradient(id, colors, attrs = 'x2="0" y2="1"', radial = false) {
  const tag = radial ? 'radialGradient' : 'linearGradient';
  const stops = colors.split(' ').map((c, i, all) => {
    const [hex, alpha = 1] = c.split('/');
    return `<stop offset="${i / (all.length - 1)}" stop-color="#${hex}" stop-opacity="${alpha}"/>`;
  }).join('');
  return `<${tag} id="${id}" ${attrs}>${stops}</${tag}>`;
}
const glow = (id, colors, attrs = '') => gradient(id, colors, attrs, true);
const sky = id => path(paint(id), 'M0 0H840V240H0Z');

function animate(enabled) {
  // 独立 SVG 会作为背景图加载，动画和渐变都留在图内。静态版不附加动画节点。
  const cycle = (art, kind, start, end, seconds) => {
    if (!enabled) return art;
    const tag = kind === 'opacity' ? 'animate attributeName="opacity"' :
      `animateTransform attributeName="transform" type="${kind}"`;
    return `<g>${art}<${tag} dur="${seconds}s" values="${start};${end};${start}" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1"/></g>`;
  };
  return {
    drift: (art, x, y, seconds) => cycle(art, 'translate', `${-x} ${-y}`, `${x} ${y}`, seconds),
    pulse: (art, dim, seconds) => cycle(art, 'opacity', 1, dim, seconds),
    turn: (art, angle, seconds) => cycle(art, 'rotate', -angle, angle, seconds),
  };
}

function meteor(x, y, duration) {
  return group(`translate(${x} ${y})`, `<g opacity="0">
    ${path('#dafbff','M0 0L102 -35L1 2Z',.75)}${disk(0,1,2,'#fff')}
    <animateTransform attributeName="transform" type="translate" values="0 0;-312 106;-312 106" keyTimes="0;.14;1" dur="${duration}s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0;1;0;0" keyTimes="0;.05;.14;1" dur="${duration}s" repeatCount="indefinite"/>
  </g>`);
}

function highClouds(motion) {
  const { drift } = animate(motion);
  return `${disk(324,58,33,'#fffbdd')}
    ${drift(path('#fffdea','M166 77Q216 73 231 69Q249 57 275 65Q287 56 310 67L375 73Z M483 54L571 46Q594 31 619 38L661 43L742 47Z',.7),34,-2,39)}
    ${drift(path('#eff9ff','M113 240V197Q175 171 196 182Q253 154 288 187Q326 178 355 205Q384 187 424 216Q464 199 497 211Q544 170 602 184Q626 148 663 159Q691 127 750 153Q811 121 904 130V240Z',.88),23,2,29)}
    ${drift(path('#ffe3d9','M92 240V218Q221 179 271 216Q313 207 349 227Q408 222 461 239Q528 204 596 207Q615 185 648 192Q723 145 800 186L940 147V240Z',.92),38,0,37)}`;
}

function orbit(night = null, motion = false) {
  const day = night === false;
  const { drift, pulse, turn } = animate(motion);
  const rand = random(410);
  // 星轨与行星环分为前后两个半椭圆，遮挡关系由绘制顺序决定。
  const rings = front => [[113,125,.44],[128,157,.94],[159,162,.74],[165,170,.85],[175,176,.8],[188,189,.5]].map(([a,b,o]) => {
    const half = (r, sweep) => `A${r} ${(r * .194).toFixed(1)} 0 0 ${sweep}`;
    return path(paint('oIce'), `M-${b} 0${half(b,+!front)} ${b} 0H${a}${half(a,+front)} -${a} 0Z`, o);
  }).join('');
  const stars = repeat(3, j => line(['#a3dfff','#ffdef6','#fff'][j],
    repeat(146 - j * 56, () => `M${rand(840)} ${rand(240)}h1`), [.6,1,1.65][j], [.64,.87,1][j]));
  const tracks = [[.98,-16],[.91,-16],[1.21,-16],[1.57,-16],[1.6,-16],[.88,17]].map(([scale,angle]) =>
    `<ellipse cx="0" cy="0" rx="266" ry="${angle>0?50:67}" transform="rotate(${angle}) scale(${scale})" fill="none" stroke="${day ? '#fff' : '#becaff'}" stroke-width=".6" opacity="${angle>0?.2:.43}"/>`).join('');
  const bands = repeat(38, i => {
    const y = -75 + i * 4;
    const bend = 17 - rand(12);
    return line(i % 4 ? '#f5cfff' : '#4642af', `M-90 ${y}q100 ${bend} 180 -9`, rand(4)+.7, i % 7 ? .13 : .35);
  });
  return svg(`<defs>
    ${day ? gradient('oSky','69aeec 9de1fc ffdcb8 ffc5c6') :
      gradient('oSky','141326 282061 251b5a 0e173d 100f27','x2="1" y2=".3"')}
    ${day ? gradient('oDawn','b5dcfa b5dcfa/.88 b5dcfa/0','x2=".4" y2="0"') : ''}
    ${glow('oNeb','ec96ff/.87 9843ff/.57 7025df/0')}
    ${glow('oMist','90fff9/.7 48bbff/.26 2538ff/0')}
    ${glow('oHalo',day ? 'fff3bc/.86 ffc2df/.46 ffbfea/0' : 'fcf0ff/.92 9874ff/.57 7553ff/0')}
    ${glow('oGas',day ? 'fffcd7 ffb784 f77387 8857bc 374693' : 'fffac8 fdb8cc b583f6 5a51cd 231667','cx=".26" cy=".12" r=".87"')}
    ${glow('oShade','101344/0 100e38/0 09083d/.1 140c46/.28 100d3c/.53 0e1549/.66 b1fffc/.98','cx=".5" cy=".5" r=".51" fx=".43" fy=".42"')}
    ${glow('oMoon','fff4ca ff9e90 955bcb 262056 3451a7','cx=".23" cy=".15" r=".91"')}
    ${gradient('oIce','78e6ff d4dfff fff0bf ffcced 99bfff 7973ea','x2="1" y2="0"')}
    <clipPath id="oSphere"><circle r="77"/></clipPath>
    <g id="oStar">${disk(0,0,17,paint('oHalo'))}${path('#fff','M-8 0Q0 -1 0 -10Q1 -1 8 0Q1 1 0 10Q0 1 -8 0')}</g>
    <g id="oPanel">${path('#adb6fa','M0 0H23V11H0Z')}${path('#4746ac','M1 1H22V10H1Z')}${line('#c9dcff','M6 1v9M12 1v9M17 1v9M1 5h21',.65)}</g>
  </defs>
  ${sky('oSky')}
  ${day ? highClouds(motion) : group('translate(463 117) rotate(-22)',`
    <ellipse rx="440" ry="88" fill="url(#oNeb)"/>
    <ellipse cx="160" cy="15" rx="276" ry="52" fill="url(#oMist)"/>
    <ellipse cx="-130" cy="-32" rx="290" ry="73" fill="url(#oMist)"/>
    ${path('#180f53','M-360 -13Q-242 -31 -100 -14T112 -8T320 -19Q161 -13 101 -3T-96 -9T-360 -13',.28)}`)}
  ${day ? '' : pulse(stars,.52,5.3)}
  ${night && motion ? meteor(605,0,11) : ''}
  ${group('translate(474 119)',`
    ${tracks}
    ${disk(-18,-18,146,paint('oHalo'))}
    ${group('rotate(-15)',`
      ${rings(false)}
      ${disk(0,0,77,paint('oGas'))}
      <g clip-path="url(#oSphere)">${bands}
        ${path('#ffcfca','M-90 -46Q-16 -19 90 -45V-37Q-15 -9 -90 -42Z',.45)}
        ${path('#ffd7ee','M-90 -6C-47 -4 -36 5 -8 2S56 7 90 -10V-3Q-24 17 -90 -1Z',.36)}
        ${line('#241650','M-86 23Q0 50 86 25',8,.55)}
        ${disk(0,0,77,paint('oShade'))}
      </g>
      ${line('#fffbd2','M-75 -17A77 77 0 0 1 47 -61',1.8,.95)}
      ${rings(true)}
      ${line('#ffffe8','M-157 0A157 30.4 0 0 0 157 0',.9)}
      ${line('#6b56be','M-140 0A140 27.1 0 0 0 140 0',.7,.6)}
    `)}
    ${drift(disk(-193,-58,13,paint('oMoon')),14,-7,18)}
    ${drift(disk(183,38,19,paint('oMoon')),19,-10,14)}
    ${drift(disk(125,53,4,paint('oGas')),42,-18,12)}
    ${disk(-233,0,4,paint('oGas'))}
    ${disk(233,-82,3,paint('oGas'))}
  `)}
  ${[[302,163,1],[368,64,.62],[445,48,.85],[600,98,.75],[693,61,1.25],[773,163,.64],[240,96,.85],[568,194,.55]].map(([x,y,s],i)=>pulse(use('oStar',`translate(${x} ${y}) scale(${s})`),.19,2.8+i*.55)).join('')}
  ${drift(group('translate(315 120) rotate(24) scale(.88)',turn(`
    ${line('#cef7ff','M-15 0H15M0 0V-14',2)}
    ${use('oPanel','translate(-32 -5)')}${use('oPanel','translate(9 -5)')}
    ${path('#ffe4b7','M-6 -6H6V6H-6Z')}${path('#f28b96','M0 -5H6V5H0Z')}
    ${path('#ebf6ff','M-7 -13A7 7 0 0 0 7 -13Z')}${disk(0,-17,1.7,'#ffe197')}`,8,8)),25,-13,16)}
  ${day ? sky('oDawn') : ''}`);
}

function pixel(night = null, motion = false) {
  const day = night === false;
  const { drift, pulse, turn } = animate(motion);
  const rand = random(19);
  // 两个画布单位为一个像素，山脊、云彩、光斑和树冠都对齐网格。
  const ridge = (y, phase, amp, color) => path(color, `M0 120${repeat(210, i =>
    `V${y + Math.round(amp * (Math.sin(i*.12+phase)+.52*Math.sin(i*.29+phase))) + rand(4)}h2`)}V120Z`);
  const pine = (x,y,s=1) => use('pFir',`translate(${x} ${y}) scale(${s})`);
  const cloud = (x,y,s=1) => use('pCloud',`translate(${x} ${y}) scale(${s})`);
  const tower = (x,y,s=1) => use('pKeep',`translate(${x} ${y}) scale(${s})`);
  const sun = repeat(46,i => {
    const w=Math.round(Math.sqrt(23**2-(i-23)**2));
    return `M${195-w} ${i+31}h${2*w}v1h-${2*w}Z`;
  });
  const moon = `${disk(195,38,38,paint('pHalo'))}
    ${group('translate(48 -3) scale(.75)', path('#f6ffde',sun))}
    ${path('#c1dbdf','M183 29h4v-2h5v4h-3v3h-6ZM180 40h3v3h-3ZM199 46h5v4h-5ZM201 32h2v2h-2Z')}`;
  const lanterns = repeat(5,i => drift(pulse(disk(151+i*17,89-i%2*8,1,'#fff392'),.1,3+i*.8),4,3+i,8+i*2));
  const stars = path('#ffe6d2',repeat(55,()=>`M${rand(420)} ${rand(34)}h1v1h-1Z`));
  return svg(`<defs>
    ${gradient('pSky',night ? '10133a 192662 3f458d 955f9a d47999' : day ? '539ce3 83d5f1 ffdd9e ffe5a9 ffc894' : '403b87 9060b0 ee859c ffb17f ffe2a1 a17fc7')}
    ${gradient('pSea',night ? '7c70b0 413c84 253265 101c44' : day ? '7fe6d4 56bece 427ba7 354879' : 'f9a38f 9280c5 4b65a9 263671')}
    ${gradient('pDark',day ? 'b6daf3 b6daf3/.83 b6daf3/0' : '171933 171933/.76 171933/0','x2=".43" y2="0"')}
    ${glow('pHalo',night ? 'b9faff 75bfff/.48 397cff/0' : 'fff9a6 ffea9c/.79 ffa651/0')}
    <g id="pCloud">
      ${path(night ? '#493e83' : day ? '#ffcb9e' : '#ea91ae','M0 0h5v-2h4v-2h7v-4h3v-2h4v-2h11v2h4v2h3v4h7v1h3v2h7v2H0Z')}
      ${path(night ? '#594f9f' : day ? '#ffebbb' : '#ffc19c','M4 -1h10v-2h6v-2h7v-2h3v-2h6v1h4v4h6v2h5v2H4Z')}
      ${path(night ? '#bcbef3' : day ? '#fffed3' : '#ffe6ae','M-7 1h65v1H-7ZM-13 4h17v1h-17ZM33 4h13v1H33Z')}
    </g>
    <g id="pFir">
      ${path('#181f46','M-1 0v-4h-4v-2h1v-2h2v-1h-2v-2h1v-2h2v-1h-1v-2h1v-3h2v3h1v2H1v1h2v2h1v2H2v1h2v2h1v2H1v4Z')}
      ${path('#286374','M0 -18v4h-2v-2h1v-2Zm0 5v2h-1v2h-3v-2h1v-2Zm0 5v2h-2v2h-3v-2h1v-2Z')}
    </g>
    <g id="pKeep">
      ${path('#422e65','M-5 0v-18h-1v-2h1v-2h2v-4h2v-4h1v-6h1v7h1v3h1v4h2v2h1v2H4V0Z')}
      ${path(night ? '#75629b' : day ? '#f7af7d' : '#c87683','M-4 -18h3v18h-3Z')}${path('#704272','M-1 -18h4v18h-4Z')}
      ${path('#4c7a97','M-5 -20v-2h2v-4h2v-3h1v5h-1v3h-2v1Z')}
      ${night === null ? path('#ffca72','M1 -36h5v1h3v2H6v-1H1ZM-3 -15h1v4h-1ZM1 -15h1v4H1Z') : group('translate(1 -36)',turn(path('#ff8758','M0 0h5v1h3v2H5V2H0Z'),10,2.8))+
        pulse(path('#ffe18a','M-3 -15h1v4h-1ZM1 -15h1v4H1Z'),.61,3.5)}
    </g>
  </defs><g transform="scale(2)" shape-rendering="crispEdges">
    ${path(paint('pSky'),'M0 0H420V120H0Z')}
    ${night ? moon : disk(195,53,57,paint('pHalo'))+path('#fff4ba',sun)}
    ${day ? '' : pulse(stars,.27,4.8)}
    ${night ? pulse(path('#fff1cf','M163 18h2v-2h1v2h2v1h-2v2h-1v-2h-2ZM224 38h1v-1h1v1h1v1h-1v1h-1v-1h-1Z'),.15,3.2) : ''}
    ${drift(cloud(93,29),12,0,28)}${drift(cloud(137,52),18,0,36)}
    ${drift(cloud(205,22),12,0,28)}${drift(cloud(300,46,1.5),18,0,36)}${drift(cloud(357,19),12,0,28)}
    ${ridge(68,.33,10,night ? '#6c5293' : day ? '#91b7ce' : '#bf7198')}
    ${ridge(74,1.1,11,night ? '#463e80' : day ? '#5299b4' : '#895694')}
    ${ridge(85,2.1,14,night ? '#263167' : day ? '#51789b' : '#5b4985')}
    ${path(paint('pSea'),'M0 82H420V120H0Z')}
    ${drift(path(night ? '#b8e5ff' : '#ffd28a',repeat(36,()=>`M${174+rand(34)} ${83+rand(23)}h${2+rand(10)}v1h-6Z`),.8),3,0,5.2)}
    ${night ? '' : drift(path('#4d386b','M164 42h3v1h2v-2h2v1h-1v2h-3v-1h-3ZM171 37h3v1h1v-1h2v1h-1v1h-3v-1h-2Z'),20,-4,20)}
    ${tower(253,65,1.4)}${tower(265,65)}${tower(274,68,.8)}
    ${path('#523567','M234 71V55h5v3h4v-3h5v2h5v-2h6v2h7v-2h5v3h4v-3h4v16Z')}
    ${path('#d7877b','M235 61h37v2h-37ZM242 66h2v3h-2ZM257 65h2v3h-2Z')}
    ${tower(234,72,.8)}${tower(270,71,.8)}
    ${path('#231f49','M247 72v-6h1v-2h4v2h1v6Z')}
    ${path('#ffbf66','M248 71v-5h1v-1h2v1h1v5Z')}
    ${path('#362d60','M206 93v-6h7v-6h6v-5h9v-6h58v-5h18v7h15v4h29v-3h50v-4h22v51H241v-6h-6v-5h-8v-6h-9v-4h-7v-4h-5Z')}
    ${path('#715483','M206 95v-8h7v-6h6v-5h9v-6h26v3h-11v5h-5v6h-6v-5h-9v7h-5v6h-5v3ZM248 81h4v10h-4ZM256 79h3v6h-3Z')}
    ${path('#5fa695','M208 87v-2h5v-4h6v-5h9v-6h41v1h-29v2h-11v5h-9v5h-5v4Z')}
    ${path('#a1f2d2','M233 73h3v13h-2v11h-4v-6h2v-7h1ZM238 76h1v14h-1Z')}
    ${motion ? '<path d="M234 75v20M237 78v10" stroke="#fff" stroke-dasharray="3 5"><animate attributeName="stroke-dashoffset" values="0;-8" dur=".8s" repeatCount="indefinite"/></path>' : ''}
    ${pulse(path('#7dcbdf','M226 96h13v2h-13ZM222 99h22v1h-22Z'),.48,2.7)}
    ${repeat(13,i=>pine(280+i*6,76+rand(9),[.6,1,1.2][rand(3)]))}
    ${path('#264766','M0 83h111v4h13v4h18v5h10v4h18v4h6v5h6v3h7v4h14v4H0ZM420 89H317v3h-31v5h-18v3h-8v5h-11v3h-10v5h-6v5h-8v2H420Z')}
    ${ridge(112,1.7,13,'#23516b')}
    ${repeat(14,i=>pine(80+i*7,107+rand(15),1+rand(4)*.5))}
    ${repeat(16,i=>pine(264+i*9,104+rand(15),1+rand(4)*.5))}
    ${path('#181f46','M0 105h121v-3h19v3h12v2h12v3h8v5h11v2h12v3H0ZM420 99H320v-1h-18v2h-13v2h-16v6h-14v5h-13v4h-9v3H420Z')}
    ${ridge(121,2,16,'#181e41')}
    ${path('#31746e','M124 107h8v-3h4v3h8v-2h4v4h8v2h9v4h10v2h-16v-3h-14v-2h-21ZM324 109h-11v-3h-8v3h-5v3h-12v-3h-4v4h-7v4h14v-2h11v-1h9v-3h13Z')}
    ${night ? lanterns : ''}
    ${pulse(path('#fbb86b',repeat(34,()=>`M${rand(2)?115+rand(65):277+rand(76)} ${100+rand(20)}h1v1h-1Z`)),.35,3.8)}
    ${path(paint('pDark'),'M0 0H420V120H0Z')}
  </g>`);
}

function sunset(night = null, motion = false) {
  const day = night === false;
  const { drift, pulse, turn } = animate(motion);
  const rand = random(91);
  // 海面的倒影沿夕阳中心铺开，公路两侧向同一处收窄。
  const shadows = night ? '#17132f' : '#311b3a';
  const reflection = repeat(96, () => {
    const y=rand(87), width=rand(46)+4;
    return `M${427+rand(90+y)-y/2-width/2} ${151+y}h${width}l-6 1h-${width}Z`;
  });
  const palm = (x,y,s) => use('sPalm',`translate(${x} ${y}) scale(${s})`);
  const stripe = [78,91,103,114,124,133,141].map((y,i)=>`M340 ${y}h200v${1+i*.7}h-200Z`).join('');
  const speck = random(79);
  const stars = repeat(2, i => pulse(line('#fff6dd', repeat(90, () => `M${speck(840)} ${speck(120)}h1.3`), i+0.7,.88), .25, 3+i*1.8));
  const lighthouse = group('translate(389 148)', `
    ${pulse(path('#fff8c8','M0 -22L97 -55L117 -35Z',.33),.13,6.4)}
    ${path('#311b46','M-5 3L-3 -17H-5V-19H-3V-25L0 -28L3 -25V-19H5V-17H3L5 3Z')}
    ${path('#b9718a','M-3 1V-16H0V1Z')}
    ${pulse(disk(0,-22,4,'#fffcbf'),.62,6.4)}`);
  return svg(`<defs>
    ${gradient('sSky',night ? '18163e 302764 55438c a05c9b e99193' : day ? 'f28a68 ffa466 ffbe70 ffd88b ffecb3' : '462448 ae435d f57460 ffab61 ffdf92')}
    ${gradient('sWater',night ? 'b16faa 654787 2f3267 211d49' : 'ff9b61 d36065 833c61 4d274f')}
    ${gradient('sSun','fff8be ffe179 ffaa42 ff7551')}
    ${gradient('sShade',night ? '281938 281938/.86 281938/0' : day ? 'ffe2ad ffe2ad/.86 ffe2ad/0' : '351c37 351c37/.9 351c37/0','x2=".41" y2="0"')}
    ${glow('sHalo',night ? 'fff1cd/.9 8fa6ff/.47 694fe4/0' : 'ffec83/.88 ffad43/.45 ff6340/0')}
    <mask id="sBands" maskUnits="userSpaceOnUse" x="340" y="10" width="200" height="155">
      ${path('#fff','M340 10H540V165H340Z')}${path('#000',stripe)}
    </mask>
    <pattern id="sFilm" width="49" height="43" patternUnits="userSpaceOnUse">
      ${line('#ffebbf',repeat(100,()=>`M${rand(49)} ${rand(43)}h.72`),.72,.32)}
    </pattern>
    <path id="sLeaf" d="M0 0Q21 -34 57 -8L40 -12L48 -6L33 -12L36 -7L25 -12L29 -6L19 -9L21 -6L12 -7L13 -4L8 -4Z"/>
    <g id="sPalm" fill="${shadows}">
      ${path(shadows,'M-4 1Q-2 -79 -23 -123Q3 -80 6 1Z')}
      ${group('translate(-22 -121)',turn([
        'rotate(5)','rotate(30) scale(.94)','rotate(62) scale(.85)','rotate(-30) scale(.88)',
        'scale(-1 1) rotate(-20) scale(.7)','scale(-1 1) rotate(2)','scale(-1 1) rotate(20) scale(1.18)',
        'scale(-1 1) rotate(42)','scale(-1 1) rotate(70) scale(.82)','rotate(100) scale(.58)'
      ].map(t=>use('sLeaf',t)).join(''),3,7.5))}
    </g>
    <path id="sGull" fill="${shadows}" d="M0 0Q6 -1 10 3Q13 -3 23 -4Q14 -1 10 6Q6 1 0 0"/>
  </defs>
  ${path(paint('sSky'),'M0 0H840V151H0Z')}
  ${night ? stars + disk(445,76,109,paint('sHalo')) + (motion ? meteor(517,0,13) : '') : disk(441,109,206,paint('sHalo'))}
  ${night ? path('#fff7cf','M462 23A51 51 0 1 0 492 101A47 47 0 0 1 462 23Z') :
    `<g mask="url(#sBands)">${disk(441,102,79,paint('sSun'))}</g>`}
  ${drift(path(night ? '#ac82ba' : day ? '#ffe1a6' : '#ffcf89','M192 65h45q9 -5 34 -4q27 -9 54 -1l62 6h-132ZM512 44h39q22 -10 43 -5q12 -3 24 1l39 4ZM293 86l88 -4l42 4ZM473 66l22 -2h60l14 2Z',.64),26,0,27)}
  ${path(night ? '#754177' : '#dc6055','M0 142L207 102L260 116L290 110L350 131L391 139L413 150H0ZM461 149l53 -21l25 5l22 -14l39 -3l54 -29l79 20l107 -38v82H461Z')}
  ${path(night ? '#4a316a' : '#994063','M0 150V83L212 119L281 126L321 136L360 141L383 151ZM489 151l62 -17l30 -4l39 -27l38 12l59 -16l123 -18v72Z')}
  ${path(paint('sWater'),'M0 150H840V240H0Z')}
  ${drift(pulse(path(night ? '#efc1de' : '#ffdb83',reflection,.72),.53,4.6),6,0,7.4)}
  ${line(night ? '#efa3bc' : '#ffbe77','M213 151h427M304 161h53M345 169h35M285 182h119M347 194h66M266 203h89M423 206h50',1.5)}
  ${path(night ? '#2d2146' : '#6a2e55','M384 154Q409 143 428 157H380ZM483 151Q521 149 549 139Q599 124 625 137L651 157Z')}
  ${night ? lighthouse : drift(use('sGull','translate(364 49) scale(.88)')+use('sGull','translate(394 61) scale(.62)')+use('sGull','translate(410 46) scale(.43)'),46,-8,24)}
  ${path(night ? '#322049' : '#56234a','M840 90Q740 100 699 121T581 145L542 155L508 157L555 162L444 183L250 240H840Z')}
  ${path(shadows,'M840 99L811 125L780 126L741 148L707 144L674 154L615 157L601 163L539 168L480 191L315 240H840Z')}
  ${palm(547,150,.24)}${palm(568,151,.34)}${palm(652,166,.92)}${palm(684,173,.66)}${palm(770,176,1.23)}
  ${path(night ? '#ba4668' : '#e06351','M512 156C648 157 468 171 462 187Q452 206 544 240H840V221Q748 189 545 181C502 173 657 154 512 156Z')}
  ${path('#ffd487','M461 188v-6h2v6ZM474 209v-9h3v10ZM505 230v-13h4v15ZM739 202v-9h4v10ZM675 193v-8h3v9Z')}
  ${path('#4a2444','M461 184v-1h2v1ZM474 204v-2h3v2ZM505 222v-3h4v3ZM739 197v-2h4v2ZM675 189v-2h3v2Z')}
  ${path(night ? '#372449' : '#4e2749','M512 156C658 158 472 171 471 187Q466 206 571 240H840Q790 198 532 183C507 173 651 155 512 156Z')}
  ${path(night ? '#ef99a7' : '#ffca74','M515 156Q604 158 524 172Q587 159 515 156ZM515 174Q494 183 520 187Q487 183 515 174ZM539 193L581 198L592 202L542 195ZM627 209L710 240H686L620 210Z')}
  ${line('#ffae6b','M602 240C405 186 470 188 530 170',2,.75)}
  ${group('translate(565 188) rotate(6)',`
    <ellipse rx="31" ry="5" fill="#301832"/>
    ${path('#2a1731','M-22 1v-14l5 -3l4 -8h24l8 10l4 2v13h-6v-4h-32v4Z')}
    ${path('#fdb673','M-15 -15l4 -7H9l6 7Z')}
    ${path('#e06550','M-23 -11l3 -3h40l4 3v7h-47Z')}
    ${path('#422039','M-23 -10h47v5h-47Z')}
    ${pulse(path(night ? '#ff564d' : '#ff9663','M-20 -9h8v3h-8ZM13 -9h8v3h-8Z'),.6,3.7)}
    ${path('#ffe0a2','M-4 -8h9v4h-9Z')}
  `)}
  ${path(shadows,'M0 129L117 132L200 149L300 207L393 226L443 240H0Z')}
  ${palm(271,207,.85)}${palm(295,213,.55)}
  ${sky('sFilm')}${sky('sShade')}`);
}

const vistas = { orbit: orbit(), pixel: pixel(), sunset: sunset() };
// 旧缩略图沿用原始配色。页面主图按时段生成，开关关闭时没有 SMIL 节点。
function vistaArt(key, night = false, motion = false) {
  const scene = key === 'pixel' ? pixel : key === 'sunset' ? sunset : orbit;
  return scene(Boolean(night), Boolean(motion));
}
export { vistas, vistaArt };
