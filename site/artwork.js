// 横幅中的纹理、树叶和花瓣只跟固定种子有关。浏览器与 Node 得到相同的 SVG。
const many = (count, fn) => Array.from({length:count}, (_,i)=>fn(i)).join('');
const n = x => Math.round(x*10)/10;
function random(seed) {
  return () => ((seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296);
}
const ref = id => `url(#${id})`;
const use = (id,x,y,s=1,r=0) =>
  `<use href="#${id}" transform="translate(${n(x)} ${n(y)}) rotate(${n(r)}) scale(${n(s)})"/>`;
const path = (fill,d) => `<path fill="${fill}" d="${d}"/>`;
const line = (color,width,d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const dot = (x,y,r,color) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${color}"/>`;
const rect = (y,h,color) => `<rect width="840" y="${y}" height="${h}" fill="${color}"/>`;
const gradient = (id,colors,radial=false) => {
  const type = radial ? 'radialGradient' : 'linearGradient';
  return `<${type} id="${id}"${radial ? '' : ' x2="0" y2="1"'}>${
    colors.map((color,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${color}"/>`).join('')
  }</${type}>`;
};
function scene(defs, art) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs>${art}</svg>`;
}

// 同一条折线生成山脊与水墨皴纹，近景的起伏比远景明显。
function crags(points, noise, random) {
  let d = 'M' + points[0].join(' ');
  for (let i=1;i<points.length;i++) {
    const [x,y] = points[i-1], [x1,y1] = points[i];
    const count = Math.max(2,Math.ceil((x1-x)/3));
    for (let j=1;j<count;j++) {
      const p=j/count;
      d += `L${n(x+(x1-x)*p)} ${n(y+(y1-y)*p+(random()-.5)*noise)}`;
    }
    d += `L${x1} ${y1}`;
  }
  return d;
}
function glints(rand,count,top,bottom,color,left=0,right=840) {
  return path(color, many(count,()=>{
    const t=rand(), x=n(left+rand()*(right-left)), y=n(top+t*(bottom-top));
    const w=n((4+rand()*39)*(.45+t)), h=n(.25+rand()*(t+.4));
    return `M${x} ${y}q${n(w*.55)} -${h} ${w} 0q-${n(w*.75)} ${h} -${w} 0`;
  }));
}
// 每个图层独立往返，原有的 SVG 坐标和 <use> 变换不受影响。
function sway(enabled, layer, seconds, from, to, type='translate') {
  if (!enabled) return layer;
  return `<g>${layer}<animateTransform attributeName="transform" type="${type}" values="${from};${to};${from}" dur="${seconds}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".42 0 .58 1;.42 0 .58 1"/></g>`;
}
function pulse(enabled,layer,seconds,low=.38) {
  if (!enabled) return layer;
  return `<g>${layer}<animate attributeName="opacity" values="1;${low};1" dur="${seconds}s" repeatCount="indefinite"/></g>`;
}
function starlight(x,y,r,motion,crescent=false) {
  const rand = random(x);
  const sky = many(3,i=>pulse(motion,many(34,()=>{
    const sx=rand()*840, sy=rand()*105;
    if (Math.hypot(x-sx,y-sy)<r+9) return '';
    return dot(sx,sy,.35+rand()*.86,i===1?'#ffe6b6':'#f4ffffca');
  }),4+i*1.7,.35));
  const moon = crescent
    ? path('#fff9d8',`M${x+8} ${y-r}a${r} ${r} 0 1 0 18 40a24 24 0 0 1 -18 -40`)
    : dot(x,y,r,'#fff9df') + dot(x-r*.32,y-r*.4,r*.23,'#e6e1c83b') +
      dot(x+r*.4,y+r*.24,r*.32,'#f0e2c934') + dot(x-r*.23,y+r*.41,r*.12,'#e9d8c53a');
  return sky + dot(x,y,3.5*r,ref('skyHalo')) + moon;
}
function lamp(x,y,r) {
  return dot(x,y,r,ref('goldHalo')) + dot(x,y,r*.11,'#fff5af');
}

function fallingPetals() {
  const rand=random(338);
  return many(12,i=>{
    const x=n(428+rand()*293), y=n(rand()*49), dx=n(87+rand()*77);
    const duration = n(12+rand()*10);
    const loop=`begin="-${n(i*duration/12)}s" dur="${duration}s" repeatCount="indefinite"`;
    return `<g transform="translate(${x} ${y})"><g>
      <animateTransform attributeName="transform" type="translate" values="0 0;-32 47;-28 72;-81 122;-91 159;-${dx} 223" ${loop}/>
      <animate attributeName="opacity" values="0;1;1;1;1;0" ${loop}/>
      ${sway(true,use('petalFall',0,0,.4+rand()*.4,rand()*130),n(4+rand()*3),'-68','54','rotate')}
    </g></g>`;
  });
}

// 夜色按材质分别选色。月光、灯火和倒影由各景独立绘制。
const nightColors = {
  ink:{
    'ede9d9':'122739','faf6eb':'355867','f8f5eb':'597888','eee9dc':'213c4a',
    '899b96':'31495b','c1c9bd':'67838c','f7f3e7':'6f8c9400','415854':'183344',
    '809088':'405e6b','dee0d2':'789397ba','f5f1e5':'79989f00','263e3c':'0c2330',
    '586f68':'1c3745','b8c3b8':'344f5c','faf6eb97':'b9dce342','f9f6e9a8':'b9dce341',
    '50696544':'b5d8e047','c657354d':'fff7c7ab','364846':'132639','637a7075':'a4c3cb62',
    'f6f2e6cc':'9ec4c690','233934':'0c1c25','40514c':'162a34','344b44':'0d2630',
    '273832':'0e1d29','586056':'1b3543','2c433e':'0b1e28',
  },
  ocean:{
    '72c8f8':'0d183c','a9e2fc':'215784','fff7d9':'8fb4c6','229cca':'23528a',
    '1fc0cc':'236889','70dcca':'1b5473','0c91ae':'102448','fffefa':'42638c',
    'e0f4fe':'324f78','ffffff98':'abc8ef32','81b9cf':'2b4d77','568fab':'1b355c',
    'fffde7a6':'afddf66e','fffecbe3':'f1ffffac','fffce8':'c6edff9e','106688':'0a223d',
    'fffdf0':'c8dbe2','adc8d8':'687e9d','fffef0':'accde0',
    'a9cf66':'3b7167','87ad55':'31586a','296b5b':'182f48','215552':'091f30',
    '528a48':'183d4b','a9c957':'386066','1e4f57':'0b192d','466685':'203251',
    '213959':'101b34','627c87':'334966','efbd80':'607593','cf9971':'304869',
    '365771':'1c314c','36516a':'ffe89d','fffbe8':'b7deeb','d8fbef':'75c4dd',
  },
  sakura:{
    'f7d7e2':'201a3c','ffe9dd':'514271','fff2da':'cd8592','f8d9d1':'9b6585',
    'e1c7d1':'613f69','c4bbd1':'2a264e','a68ea9':'725d8c','d6afbf':'493967',
    'eac5ca':'3c3156','fff9f7':'d9cce8','fbe2dcbd':'b795c067','c4a0bd':'493762',
    'a588a9':'312750','fff1caa1':'ffc4c173','fff6ecad':'edb8cc48','fff7eec9':'ffd5ed67',
    'fff8e780':'d490a962','fffefd':'ffe2f2','ffd8e1':'ef97bf','ef79a1':'a7548b',
    '62364b':'21152d','855567':'392543','6e3c54':'261735','c34370':'532b57',
    'db507e':'82355f','f18da5':'b55380','ffacc5':'c96a94','ce7093':'76355a',
    'f79dab':'97456d','ffbac1':'dd75a1','f5a0b2':'ac527d','885978':'37294d',
    '8e5775':'41244c','765370':'342443','59374d':'201c3c','f0b486':'ffe09c',
  },
};

function inkPainting(night=false,motion=false) {
  const rand = random(312);
  const brush = many(40,i=>{
    const x=n((i-20)*1.3), y=n(-5-rand()*9+Math.abs(x)*.27);
    return `M0 0Q${n(x*.7)} ${n(y*.8)} ${x} ${y}Q${n(x*.7)} ${n(y*.8+1.6)} 0 0`;
  });
  const defs =
    gradient('inkSky',['#ede9d9','#faf6eb','#f8f5eb','#eee9dc']) +
    gradient('inkSun',['#f08a64','#cb432e']) +
    gradient('inkHigh',['#899b96','#c1c9bd','#f7f3e7']) +
    gradient('inkRock',['#415854','#809088','#dee0d2','#f5f1e5']) +
    gradient('inkBank',['#263e3c','#586f68','#b8c3b8']) +
    `<pattern id="inkFibres" patternUnits="userSpaceOnUse" width="157" height="93">
      ${path('#7b663918',many(135,()=>`M${n(rand()*157)} ${n(rand()*93)}l${n(rand()*4+.4)} ${n(rand()-.5)}l-1 .5`))}
    </pattern>
    <g id="inkFlock">${path('#364846','M-11 -4Q-4 -5 0 0Q4 -6 11 -6Q4 -4 .3 2Q-5 -3 -11 -4')}</g>
    <g id="inkPine">
      ${path('#344b44','M-1 0L0 -42L2 0M0 -37l-6 6 6 -2 5 1 -5 -6M-1 -31l-8 7 8 -2 9 1 -7 -6M0 -25l-12 7 10 -3 14 2 -11 -6M0 -19l-14 8 14 -4 12 3 -11 -7')}
    </g>
    <g id="inkNeedles">
      ${path('#233934',brush)}
      <g transform="translate(1 -2) scale(.72 1.1)">${path('#40514c',brush)}</g>
    </g>
    <g id="inkBough">
      ${line('#273e37',1.4,'M0 5Q-12 -4 -28 -2M-11 1Q0 -10 8 -12M-1 4L24 2')}
      ${use('inkNeedles',-25,-2,.7,-10)}${use('inkNeedles',-12,0,.9,4)}
      ${use('inkNeedles',7,-10,.8,0)}${use('inkNeedles',22,2,.9,12)}
    </g>`;
  function range(points, base, fill, rough, texture) {
    const ridge = crags(points,rough,rand);
    const taper=night && fill==='inkRock' ? 49 : 0;
    const start=points[0][0]-taper, end=points.at(-1)[0]+taper;
    const strokes = points.slice(1).map(([x,y],i)=>{
      const [a,b]=points[i];
      return many(Math.floor((x-a)/3),()=>{
        const t=rand(), sx=n(a+t*(x-a)), sy=n(b+t*(y-b)+rand()*7);
        const dy = n(Math.max(0,base-sy)*(.2+rand()*.5));
        const dx = n((b>y?-1:1)*dy*(.22+rand()*.34));
        return `M${sx} ${sy}q${n(dx*.6)} ${n(dy*.3)} ${dx} ${dy}q${n(-dx*.35)} -${n(dy*.65)} ${n(-dx)} -${dy}`;
      });
    }).join('');
    return path(ref(fill),ridge + `L${end} ${base}H${start}Z`) + path(texture,strokes);
  }
  const far = [[0,146],[110,132],[185,145],[254,94],[268,99],[312,65],[334,95],[353,85],[411,126],[457,114],[501,82],[526,102],[563,78],[595,110],[646,105],[760,123],[840,92]];
  const near = [[475,158],[520,144],[542,127],[560,123],[584,92],[596,103],[613,87],[632,56],[645,64],[658,86],[689,115],[737,78],[780,100],[840,66]];
  const water = sway(motion,glints(rand,104,161,239,'#50696544'),14,'-4 0','5 1') +
    pulse(motion,glints(rand,20,162,206,'#c657354d',405,457),7);
  const mountains = range(far,165,'inkHigh',4,'#56685e29') +
    range([[0,162],[112,137],[134,109],[162,128],[195,87],[234,115],[248,119],[260,133],[279,117],[316,144],[353,130],[396,152]],175,'inkRock',6,'#475d553d') +
    range(near,174,'inkRock',5,'#334d4342') +
    sway(motion,path('#f9f6e9a8','M80 130Q242 137 355 153L200 152ZM462 144Q551 138 647 139L526 148ZM470 120Q563 124 597 117L550 124Z'),34,'-16 0','18 -2') +
    range([[497,202],[528,197],[549,192],[554,182],[614,156],[658,142],[682,111],[699,122],[709,111],[745,66],[798,99],[840,68]],202,'inkBank',6,'#23393461');
  const trees = many(14,i=>use('inkPine',632+i*6+rand()*7,155-i*3.6+rand()*14,.25+rand()*.55,rand()*24-12));
  const pines = `<g>
    ${path('#273832','M854 -21C789 -8 769 25 726 31L672 24L631 40L580 43L627 44L673 31L730 42Q768 34 792 32L854 6Z')}
    ${path('#586056','M832 -4L782 22L729 38L756 34L798 23L839 -1')}
    ${line('#273832',3.5,'M765 29L723 58L682 64L657 81M718 57L732 63L753 62M704 33L685 13L660 10M649 36L622 21L595 22M644 36L604 62L573 65')}
    ${line('#273832',1.4,'M690 62L664 56L642 62M666 74L677 83M741 62L751 73M774 31L770 48L784 62L814 58')}
    ${[[591,22,.9],[630,24,.7],[571,65,.7],[599,54,.8],[626,41,.9],[658,10,1.2],[682,18,.7],[643,62,.7],[661,81,1],[726,59,.8],[753,70,.8],[801,58,1.2],[784,16,.9],[716,8,1.3],[839,44,1]].map(([x,y,s])=>use('inkBough',x,y,s,rand()*14-7)).join('')}
  </g>`;
  const boat = `<g transform="translate(470 185)">
    ${path('#49504c46','M-55 3L53 1L32 5L46 7L-22 7L-19 5Z')}
    ${path('#253730','M-50 -8Q-14 -1 46 -6Q37 2 18 2H-29Q-42 0 -50 -8')}
    ${path('#94805e','M-19 -5Q-18 -22 -9 -21L10 -19Q17 -18 19 -5Z')}
    ${path('#453d31','M2 -5Q4 -22 12 -18Q17 -16 18 -5Z')}
    ${line('#554d3c',1,'M-14 -6Q-14 -17 -7 -21M-8 -6Q-8 -16 -2 -20M-2 -6Q-1 -18 5 -19')}
    ${line('#364536',1.1,'M-50 7L-25 -23')}
    ${path('#202f2b','M-36 -21L-30 -27L-23 -22ZM-30 -21L-26 -21L-25 -17L-21 -7L-33 -6L-32 -12L-38 -14L-37 -15L-32 -15Z')}
    ${path('#9f3d27','M-31 -18L-26 -19L-18 -16L-26 -17Z')}${night ? pulse(motion,lamp(10,-11,18),4.5,.7) : ''}
  </g>`;
  return scene(defs,
    rect(0,240,ref('inkSky')) + (night ? starlight(440,72,30,motion) : dot(440,76,32,ref('inkSun'))) +
    sway(motion,path('#faf6eb97','M375 87Q415 86 468 89L510 87L461 91Z'),29,'-17 0','19 0') +
    mountains + trees + water +
    path('#536c64ad','M484 201L513 196L519 201L546 197L561 201L631 199L569 205L503 202Z') +
    path('#f6f2e6cc','M470 204L504 200L529 203L559 202L580 205L630 200L611 204Z') +
    glints(rand,23,198,217,'#637a7075',492,635) +
    (night ? pulse(motion,glints(random(46),13,190,214,'#ffd3759e',463,479),8) : '') +
    sway(motion,boat,8,'-3 -1','3 1') +
    [[345,58,.8],[386,71,.55],[369,50,.6],[405,99,.45],[487,54,.5],[511,42,.9]].map(([x,y,s])=>use('inkFlock',x,y,s,rand()*27-11)).join('') +
    path('#2c433e',crags([[624,240],[697,217],[724,219],[766,193],[791,207],[844,167]],7,rand)+'V244Z') +
    many(18,i=>use('inkPine',697+i*9+rand()*14,235-i*2.5+rand()*14,.45+rand()*1.6,rand()*30-20)) +
    pines + rect(0,240,ref('inkFibres')));
}

function summerBay(night=false,motion=false) {
  const rand=random(755);
  const defs =
    gradient('baySky',['#72c8f8','#a9e2fc','#fff7d9']) +
    gradient('bayWater',['#229cca','#1fc0cc','#70dcca','#0c91ae']) +
    gradient('bayGlow',['#fffad1bd','#fff5ba00'],true) +
    gradient('bayGreen',['#87ad55','#296b5b']) +
    gradient('bayRock',['#466685','#213959']) +
    `<g id="bayCloud">
      ${path('#fffefa','M0 1Q11 -4 29 -3Q31 -14 45 -13Q54 -26 69 -21Q77 -41 95 -37Q115 -36 118 -15Q130 -17 137 -8Q155 -7 160 -2L202 1Q90 7 0 1')}
      ${path('#e0f4fe','M22 1Q55 -1 65 -9Q69 -13 79 -13Q77 -21 89 -23L104 -31Q97 -20 104 -15Q109 -8 121 -10L137 -2L161 1Z')}
    </g>
    <g id="bayGull">
      ${path('#245071','M-15 -4Q-10 -8 0 -1Q7 -8 15 -4Q5 -6 0 3Q-6 -5 -15 -4')}
      ${path('#fff','M-15 -4Q-6 -6 0 1Q6 -6 15 -4Q7 -3 0 4Q-9 -4 -15 -4')}
    </g>
    <g id="baySail">
      ${line('#294667',1,'M0 -53V1')}
      ${path('#fffef0','M-2 -49L-2 -8L-19 -6Q-7 -25 -2 -49M2 -42Q17 -25 16 -8L2 -9Z')}
      ${path('#e16c3d','M-1 -52L-13 -49L-1 -48M-19 -6L-15 -11L-2 -13L-2 -8Z')}
      ${path('#204364','M-24 -4L22 -5L14 1H-16Z')}
      ${path('#fff8e488','M-18 3L17 3L3 6L11 9L-2 11L-6 8L-15 7L-6 5Z')}
    </g>
    <g id="bayShrub">
      ${path('#215552','M-18 4Q-19 -9 -10 -9Q-3 -21 5 -14Q13 -14 14 -6Q22 -5 21 4Z')}
      ${path('#528a48','M-17 -3Q-16 -12 -9 -12Q-3 -21 6 -13Q13 -14 14 -6Q7 -9 2 -2Q1 -7 -5 -5L-10 0Z')}
      ${path('#a9c957','M-14 -7Q-8 -16 -2 -15L3 -13L-3 -10L-6 -11Z')}
    </g>`;
  const sky = rect(0,144,ref('baySky')) +
    (night ? starlight(413,72,27,motion,true) : dot(416,82,96,ref('bayGlow')) + dot(416,82,25,'#fffde5')) +
    sway(motion,use('bayCloud',102,94,1.3) + use('bayCloud',266,109,.9) + use('bayCloud',310,121,.5),48,'-19 0','22 0') +
    sway(motion,use('bayCloud',535,113,1.6) + use('bayCloud',676,76,1.4),42,'15 1','-20 -2') +
    path('#ffffff98','M558 33L740 27Q645 37 558 33M261 51Q331 48 391 52L336 54ZM428 112L596 110L493 114Z') +
    path('#81b9cf','M0 146V78L125 118L183 113L223 120L266 102L277 110L311 97L361 127L389 133L451 136L477 130L515 131L598 111L717 82L840 130V147Z') +
    path('#568fab','M0 144V100Q182 109 214 125L261 117L299 128L335 123L364 138L404 141L486 141L526 136L562 119L658 125L840 88V146Z');
  const waves = rect(140,100,ref('bayWater')) +
    path('#0074a869','M0 153L306 144L442 149L357 155L468 156L101 174L385 164L476 168L147 188L0 179ZM840 138L458 148L538 152L477 159L840 167Z') +
    path('#15618e87','M840 173L589 162L522 174L570 179L632 176L601 181L792 198L838 193Z') +
    sway(motion,glints(rand,100,141,237,'#fffde7a6'),12,'-6 0','6 1') +
    pulse(motion,glints(rand,63,143,218,'#fffecbe3',368,439),6.2) +
    path('#fffce8','M224 185Q358 181 398 173L348 184ZM392 205Q478 200 533 187L507 196L543 195Q439 200 392 205Z') +
    sway(motion,use('baySail',316,153,.4),13,'-4 0','4 -1') +
    sway(motion,sway(motion,use('baySail',392,174,1),7,'-2 392 174','2 392 174','rotate'),17,'-5 0','6 -1') +
    use('baySail',454,147,.3);
  const cliffs =
    path(ref('bayRock'),'M475 154L499 147L507 130L539 116L575 110L601 122L643 96L693 109L740 79L840 55V218L741 202L705 178L669 179L610 163L572 164L547 155Z') +
    path('#627c87','M499 147L509 132L529 126L513 149L548 129L539 148L505 151L522 143ZM576 127L565 153L576 149L572 158L596 161L582 142L598 122ZM631 126L605 147L624 164L618 155L631 149L645 121ZM687 123L660 133L673 169L677 137L710 121Z') +
    path('#efbd80','M502 145L509 129L537 120L517 137ZM567 128L561 141L560 129L547 148L551 128ZM590 126L580 146L609 124L622 112ZM654 124L639 158L659 133L690 108ZM702 121L693 150L735 115L746 87Z') +
    path(ref('bayGreen'),'M491 149Q514 118 545 117L600 116L649 98L700 100L758 78L840 46V127L762 118Q708 105 640 130L618 121Q587 136 553 126L522 134Z') +
    path('#a9cf66','M508 134Q537 111 611 116L682 101L646 115L599 120L565 119Z') +
    path('#365771','M711 166L743 132L774 117L754 170L782 150L807 111L841 95V197L807 180L794 196L755 166Z') +
    path('#cf9971','M751 126L775 111L764 139L757 137L741 161ZM803 141L826 108L810 150L805 150L794 169Z') +
    many(16,i=>use('bayShrub',622+i*14+rand()*9,116-i*1.8+rand()*10,.45+1.4*rand(),rand()*26-15)) +
    line('#fffbe8',2,'M458 157Q485 158 501 153L542 155L571 165L595 164Q613 164 641 175L620 175L671 182L701 180Q697 188 745 198L804 211') +
    line('#d8fbef',1,'M550 168L590 170L582 172M648 186L679 184L721 195M528 160L499 158L486 161');
  const lighthouse = `<g transform="translate(560 117)">
    ${path('#263f5c','M-19 1L-11 -40H9L16 2Z')}
    ${path('#fffdf0','M-17 1L-9 -40H8L13 1Z')}
    ${path('#adc8d8','M4 -40L9 -40L14 1H4Z')}
    ${path('#ee6248','M-13 -21L-11 -32H10L12 -21Z')}
    ${path('#aa3839','M5 -32H10L12 -21H5Z')}
    ${path('#204054','M-14 -41H14L10 -37H-10ZM-9 -43V-56H9V-43ZM-7 1V-9Q-4 -14 -1 -9V1Z')}
    ${path('#f4be5e','M-7 -54H-2V-45H-7ZM0 -54H4V-45H0Z')}
    ${path('#ea5746','M-13 -55L0 -65L12 -55Z')}
    ${line('#23455b',1,'M0 -63V-70M-13 -40V-47H13V-40M-4 -47V-41M5 -47V-41M-9 -37H9')}
    ${dot(0,-70,1.6,'#24354d')}
    ${path('#fef1d4','M13 0V-12H47V1Z')}
    ${path('#bd4241','M8 -12L16 -20H40L49 -12Z')}
    ${path('#36516a','M17 -9H23V-3H17ZM28 -9H33V0H28ZM38 -9H43V-3H38Z')}
  </g>`;
  const beacon = night ?
    sway(motion,path(ref('bayBeam'),'M560 68L260 80L260 142Z'),21,'-9 560 68','22 560 68','rotate') +
    pulse(motion,lamp(558,68,42),10.5,.62) + lamp(582,111,10) +
    pulse(motion,glints(random(57),15,169,208,'#ffde8998',548,576),7) : '';
  return scene(defs+(night ? '<linearGradient id="bayBeam"><stop stop-color="#fff1b000"/><stop offset="1" stop-color="#ffe997a6"/></linearGradient>' : ''),sky+waves+cliffs+lighthouse + beacon +
    use('bayShrub',533,123,.5)+use('bayShrub',615,117,.6) +
    (night ? '' : sway(motion,use('bayGull',484,67,.85,-16)+use('bayGull',448,48,.6,10)+use('bayGull',353,78,.55,14),24,'-14 4','15 -5')) +
    path('#106688','M0 247V226Q115 205 273 232Q312 241 440 217Q480 210 528 223L724 238V245Z') +
    path('#1e4f57','M608 244L697 218L760 195L840 171V245Z') +
    many(11,i=>use('bayShrub',669+i*18,250-i*4+rand()*16,.8+rand()*1.8,rand()*37-25)) +
    many(21,i=>dot(685+i*8,240-i*2.1+rand()*12,rand()*1.7+.9,i%2?'#f2c54d':'#f5efd0')));
}

function springLetter(night=false,motion=false) {
  const rand = random(9172);
  const defs =
    gradient('petalSky',['#f7d7e2','#ffe9dd','#fff2da']) +
    gradient('petalLake',['#f8d9d1','#e1c7d1','#c4bbd1']) +
    gradient('petalLight',['#fffee8','#fffcdc00'],true) +
    gradient('petalMountain',['#a68ea9','#d6afbf','#eac5ca']) +
    gradient('petalBloom',['#fffefd','#ffd8e1','#ef79a1']) +
    `<g id="petalFall">
      ${path('#ef739c','M0 0Q-10 -7 -5 -15L-1 -13L0 -17Q6 -13 0 0')}
      ${path('#ffaec2','M0 0Q-1 -9 -5 -15L-1 -13L0 -17Q6 -13 0 0')}
    </g>
    <g id="petalFlower">
      ${many(5,i=>`<g transform="rotate(${i*72})">
        ${path(ref('petalBloom'),'M0 1C-4 0 -9 -11 -3 -12Q-1 -12 0 -10Q3 -13 5 -11C9 -7 4 0 0 1')}
        ${line('#ef8daa',.45,'M0 0V-5M0 0L2 -5')}
        ${dot(1,-5,.75,'#bb5b5b')}
      </g>`)}
      ${dot(0,0,2.1,'#e3638d') + dot(0,0,1,'#f9c970')}
    </g>
    <g id="petalCluster">
      ${path('#c34370','M-26 3Q-28 -13 -13 -15Q-9 -30 5 -25Q24 -27 28 -11Q43 -3 30 9Q21 28 7 20Q-9 29 -18 20Q-28 21 -26 3')}
      ${many(16,i=>dot(24*Math.cos(i*2.4),16*Math.sin(i*2.4),7+rand()*6,['#db507e','#f18da5','#ffacc5'][i%3]))}
      ${many(9,i=>use('petalFlower',26*Math.cos(i*.7),17*Math.sin(i*.7),.58+rand()*.42,rand()*60))}
      ${use('petalFlower',-2,-8,1.1,26)}${use('petalFlower',12,5,1.1)}${use('petalFlower',-12,10,.86,28)}
    </g>
    <g id="petalShore">
      ${path('#8f6b89','M-21 4Q-13 -10 0 -5Q12 -11 20 3Z')}
      ${many(14,i=>dot(-16+i*2.5,-5-rand()*6,3+rand()*3,['#ce7093','#f79dab','#ffbac1','#f5a0b2'][i%4]))}
    </g>`;
  const sky = rect(0,165,ref('petalSky')) +
    (night ? starlight(438,80,27,motion) : dot(468,106,108,ref('petalLight')) + dot(471,98,32,'#fffdee')) +
    sway(motion,path('#fff6ecad','M255 94L326 98L461 96L344 102ZM418 118L521 113L629 120L527 116ZM326 65L395 61L449 64L389 66Z'),33,'15 0','-18 -1') +
    path(ref('petalMountain'),'M135 165Q323 137 384 83L403 83Q464 144 594 163Z') +
    path('#fff9f7','M334 116Q366 102 384 83L403 83Q421 102 452 118L424 109L437 123L408 104L409 112L400 101L394 113L391 96L387 105L381 103L361 121L372 105Z') +
    path('#fbe2dcbd','M404 92Q441 120 489 138L451 133L468 148L413 112L420 125Z') +
    path('#c4a0bd',crags([[0,105],[140,127],[199,114],[241,130],[311,125],[331,132],[404,149],[451,136],[482,144],[573,111],[640,133],[738,89],[840,108]],3,rand)+'V167H0Z') +
    path('#a588a9','M0 169V129L230 142L311 130L384 161L448 166L529 152L574 138L649 146L745 120L840 108V169Z');
  const lake = rect(164,76,ref('petalLake')) +
    path('#fff1caa1','M429 164H502L468 171L508 176L459 181L481 183L448 189L485 190L451 194L477 202L387 215L446 199L416 196L452 189L440 185L452 178L430 173Z') +
    path('#886e9180','M492 166H563L559 174L542 175L543 178L561 181L536 185L528 194L512 182L524 178Z') +
    sway(motion,glints(rand,107,165,240,'#fff7eec9'),13,'-7 1','8 0') +
    path('#96617f','M0 167V151L170 159L215 148L274 159L321 166Z') +
    many(16,i=>use('petalShore',22+i*18+rand()*14,160+rand()*7,1+rand()*1.3,rand()*12-6)) +
    path('#885978','M0 171V160Q70 166 114 163T208 165L274 161L318 167Z') +
    glints(rand,19,167,179,'#fff8e780',82,300);
  const pagoda = `<g transform="translate(534 165)">
    ${path('#774258','M-21 0H21L14 -45H-14Z')}
    ${line('#694058',1.5,'M0 -41V-73')}
    ${many(4,i=>line('#74435b',1,`M-2 -${59+i*3}h4`))}
    ${many(3,i=>`<g transform="translate(0 -${i*16}) scale(${1-i*.13} 1)">
      ${path('#c55a60','M-16 0V-15H16V0Z')}
      ${path('#f0b486','M-13 0V-11H-9V0ZM-6 0V-11H-2V0ZM2 0V-11H6V0ZM9 0V-11H13V0Z')}
      ${path('#59374d','M-27 -18Q-14 -16 0 -28Q14 -16 27 -18Q24 -12 16 -12H-16Q-24 -12 -27 -18')}
      ${line('#dd8085',1.1,'M-24 -17Q0 -14 24 -17M-21 -3H21')}
    </g>`)}
  </g>` +
    path('#765370','M445 169Q508 156 561 161L684 140L806 167L840 192Z') +
    many(16,i=>use('petalShore',489+i*23+rand()*11,163-i*.46+rand()*9,i<3?.6:.7+rand()*1.5,rand()*25-12)) +
    path('#8e5775','M560 171L585 164L626 161L659 164L701 155L726 158L780 148L840 178Z') +
    line('#fff4e6',1.6,'M467 169L555 171M480 174L544 174M358 166L394 166');
  const branch =
    many(18,i=>use('petalCluster',424+i*25,-13+rand()*28,.6+rand()*.54,rand()*80)) +
    path('#62364b','M855 -3Q729 13 677 43L607 30L545 32L482 18L418 27L478 22L548 41L601 38L680 60L747 35L766 47L689 86L651 85L608 107L656 91L700 93L778 54L852 32Z') +
    path('#855567','M778 37L751 30L676 52L643 43L681 48L779 15L828 12Z') +
    line('#6e3c54',4,'M630 38L586 55L544 56L497 81M568 56L548 73L501 99M734 75L715 104L661 132M708 103L748 130L806 141M560 35L538 15L482 4M626 93L578 81L539 90') +
    line('#6e3c54',1.7,'M532 64L505 53L480 56M516 69L469 85M555 69L550 101L575 114M679 119L635 120L589 141M608 48L589 73L573 77M492 22L473 43L433 51') +
    [[452,23,.59],[485,11,.94],[524,18,.62],[545,1,1.1],[579,20,.68],[610,8,1.1],[649,17,.86],[698,16,1.2],[752,8,1.3],[801,27,1.3],[831,3,1.7],
    [417,25,.45],[461,43,.5],[497,50,.48],[493,79,.38],[552,51,.56],[578,62,.4],[523,86,.32],[552,103,.31],[595,81,.4],
    [622,110,.36],[666,79,.56],[698,101,.73],[667,132,.44],[708,140,.54],[771,118,1.3],[816,88,1.7],[826,138,1.55],[745,66,.88],[820,177,1.2]]
    .map(([x,y,s])=>use('petalCluster',x,y,s,rand()*120)).join('') +
    many(20,i=>use('petalFall',319+rand()*431,69+rand()*161,.3+rand()*.48,rand()*360)) +
    many(13,i=>use('petalCluster',604+i*23,263-i*3+rand()*24,.85+rand()*1.1,rand()*120)) +
    use('petalFlower',671,216,1.2,26)+use('petalFall',412,152,.72,-42)+use('petalFall',361,194,.78,74);
  const lanterns = night ?
    pulse(motion,lamp(534,148,30) + lamp(534,128,14) + lamp(495,159,10) + lamp(580,158,12),6.5,.66) +
    sway(motion,glints(random(58),18,173,222,'#ffcd77ab',505,543),10,'-3 0','4 0') : '';
  return scene(defs,sky+lake+pagoda+lanterns+branch+(motion ? fallingPetals() : ''));
}

const scenes = {ink:inkPainting(), ocean:summerBay(), sakura:springLetter()};

function sceneArt(key,night=false,motion=false) {
  if (!Object.hasOwn(scenes,key)) key = 'ink';
  const draw = key === 'ocean' ? summerBay : key === 'sakura' ? springLetter : inkPainting;
  if (!night) return motion ? draw(false,true) : scenes[key];
  const palette = draw === summerBay ? nightColors.ocean : draw === springLetter ? nightColors.sakura : nightColors.ink;
  const halos = gradient('skyHalo',['#fff9df85','#e4eff522','#e4eff500'],true) +
    gradient('goldHalo',['#fff59cee','#ffa74444','#ffa74400'],true);
  return draw(true,motion).replace('<defs>','<defs>'+halos)
    .replace(/#([a-f0-9]{6,8})\b/gi,(value,id)=>palette[id] ? '#'+palette[id] : value);
}

export { scenes, sceneArt };
