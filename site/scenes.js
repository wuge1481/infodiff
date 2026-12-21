// 各张封面和季节装饰分层绘制。固定的几何图形在日夜切换时只更换光源和颜色。
const collections={
  plain:['极简白纸','#3a5c69','light','sans',5,'none'],
  scope:['深空观测站','#415fa7','dark','sans',18,'dots'],
  prism:['未来科技','#00788a','dark','sans',12,'grid'],
  jade:['东方山水','#79602e','light','serif',4,'paper'],
  rain:['雨夜城市','#80438b','dark','sans',15,'none'],
  meadow:['自然治愈','#477330','light','serif',27,'none'],
  shell:['复古终端','#006439','dark','mono',1,'grid'],
  eink:['电子墨水','#111111','light','serif',0,'none'],
  press:['杂志编辑部','#b73325','light','serif',0,'none']
};
const seasons={off:'关闭',auto:'自动',spring:'春',summer:'夏',autumn:'秋',winter:'冬'};
function seasonFor(d,now=new Date()) {
  if(d.name==='classic'||!Object.hasOwn(seasons,d.season)) return 'off';
  return d.season==='auto'?['winter','spring','summer','autumn'][Math.floor((now.getMonth()+1)%12/3)]:d.season;
}
function activity(d,reduced,hidden) {
  const allow=!reduced&&!hidden&&!d.eco&&d.name!=='classic'&&d.name!=='eink';
  return {
    motion:Boolean(allow&&d.motion&&d.cover!=='photo'&&d.cover!=='eink'),
    seasonal:Boolean(allow&&d.seasonMotion&&seasonFor(d)!=='off')
  };
}
const many=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const mix=i=>((i*16807+47)*(i*7717+27)%65521)/65521;
const svg=(body,defs='')=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 280" preserveAspectRatio="xMidYMid slice" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs>${body}</svg>`;
const path=(fill,d)=>`<path fill="${fill}" d="${d}"/>`;
const pen=(color,d,width=1)=>`<path stroke="${color}" stroke-width="${width}" fill="none" d="${d}"/>`;
const circle=(x,y,r,color)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const box=(x,y,w,h,color)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
const gradient=(id,colors,radial=false)=>{
  const stops=colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('');
  return radial?`<radialGradient id="${id}">${stops}</radialGradient>`:
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>`;
};
const sky=box(0,0,840,280,'url(#sky)');
const float=(on,body,dx,dy,time=7)=>on?`<g>${body}<animateTransform attributeName="transform" type="translate" values="0 0;${dx} ${dy};0 0" dur="${time}s" repeatCount="indefinite"/></g>`:body;
const pulse=(on,body,time=6)=>on?`<g>${body}<animate attributeName="opacity" values="1;.32;1" dur="${time}s" repeatCount="indefinite"/></g>`:body;
const light=(x,y,w)=>circle(x,y,w,'url(#glow)');
const stars=(n,color)=>many(n,i=>circle(Math.floor(840*mix(i)),Math.floor(200*mix(i+19)),i%3===2?1.45:.7,color));
const birds=ink=>pen(ink,'M392 94q8 -6 16 1q5 -8 14 -7M360 106q6 -4 11 0q3 -6 10 -7M363 78q7 -2 11 4q5 -4 11 -3',1.8);
function white(night,on) {
  const line=night?'#aac6da77':'#92a3ac88';
  const crane=path('#fff','M356 104L507 121L594 62L558 140L489 178L449 206L454 172L408 152L373 107Z')+
    path('#b5c8d8','M411 151L433 100L512 130L490 179L449 206L454 172Z')+
    path('#f8fbfc','M408 152L420 92L512 130L445 141Z')+
    path('#8099ae','M450 206L485 135L512 130L490 179Z')+
    path('#dae4eb','M485 135L459 54L546 125L559 141L489 179Z')+
    path('#fff','M490 179L459 54L535 139Z')+path('#70859c','M559 141L594 62L620 80L593 76Z')+
    pen(line,'M408 152L485 135L489 179M489 179L532 139L558 141M489 179L459 54');
  return svg(sky+circle(505,135,108,night?'#304457':'#e4edf0')+
    pen(line,'M210 164H752M334 234H663M260 177H344M684 147H780M365 76h23M644 68h24')+
    circle(637,80,13,night?'#f2d59e':'#d49d72')+
    `<ellipse cx="499" cy="228" rx="88" ry="7" fill="${line}"/>`+float(on,crane,0,-9,8),
    gradient('sky',night?['#1a252f','#273846']:['#fcfdfd','#f1f5f6']));
}
function observatory(night,on) {
  const dark=night?'#101335':'#364975';
  const accent=night?'#a9dfff':'#faf9ff';
  const cloud=path('url(#aurora)','M165 -24C410 39 531 47 665 -30L880 -28V83C585 192 388 25 165 -24');
  const planet=circle(427,93,40,'url(#planet)')+pen('#f5d3b6','M389 92C310 159 530 67 464 75',3);
  const dome=box(515,172,128,54,dark)+
    path('url(#dome)','M515 177A64 64 0 0 1 643 177Z')+
    pen(dark,'M515 177H643M558 116Q533 127 530 176M578 113Q556 123 555 176M591 114Q615 134 616 176',1.4)+
    pen(dark,'M538 131L584 168',23)+pen(accent,'M510 100L570 151',13)+
    pen(dark,'M504 96L532 120',18)+pen('#c0f5ff','M496 103L509 88',4)+
    box(515,181,128,5,accent)+many(7,i=>box(526+i*16,194,10,8,i%4===0?'#ffa379':'#b4d4fa'))+
    pen(dark,'M513 193V164M647 193V164M513 165H647M513 169H647',1);
  return svg(sky+float(on,cloud,40,14,23)+light(549,116,168)+
    stars(92,night?'#dde6ff':'#ffffff99')+pulse(on,stars(47,'#ffffff'),4)+
    float(on,planet,4,-4,14)+
    path(night?'#4a4378':'#a291bc','M0 200L130 100L231 179L356 133L417 176L484 151L584 176L759 116L840 150V280H0Z')+
    path(night?'#252555':'#586796','M0 179L178 137L293 204L374 198L451 157L523 197L643 161L731 182L840 131V280H0Z')+
    dome+path(dark,'M0 227L274 230L355 221L429 239L511 215L670 211L757 201L840 184V280H0Z')+
    pulse(on,pen('#e9a97e','M310 280L389 258L362 254L485 234L526 218',2)),
    gradient('sky',night?['#080e2c','#373873','#9c7eb9','#fd947c']:['#426cbd','#aec9f4','#ffd8c0'])+
    gradient('glow',['#e6b5ff70','#d59fff00'],true)+gradient('planet',night?['#fff7d2','#ef8f86','#765492']:['#fffbe7','#ffb794','#de8293'])+
    gradient('aurora',['#90f3fd00','#8ff4e358','#aaf6d500'])+gradient('dome',['#fff4dc','#b3bedf','#526aa2']));
}
function circuit(night,on) {
  const trace=night?'#478aa5':'#619bb6';
  const ink=night?'#39fcee':'#097597';
  const wire=many(10,i=>{
    const d=11*i, x=422+d, y=162+Math.round(d/2);
    return pen(trace,`M${x} ${y}l-80 40h-39l-164 82M${x+123} ${y-61}l96 -48h35l151 -76`,1.4)+circle(x-80,y+40,3,ink)+circle(x+219,y-109,2,ink);
  });
  const slab=(y,shade)=>`<g transform="translate(0 ${y})">`+
    path(night?'#032339':'#6092b2','M405 144L522 203L639 144V157L522 216L405 157Z')+
    path(shade,'M405 144L522 85L639 144L522 203Z')+
    pen(ink,'M405 144L522 85L639 144L522 203Z',2)+
    pen('#b5fdff','M450 144L522 108L594 144L522 180Z')+
    many(6,i=>box(535+8*i,202-i*4,4,3,ink))+'</g>';
  const cube=path('url(#glass)','M471 117V61L522 35L573 61V117L522 143Z')+
    pen(ink,'M471 117V61L522 35L573 61V117L522 143ZM471 61L522 88L573 61M522 88V143',2)+
    pen('#f8ffff','M481 71V111L490 116M481 61L522 41L539 50',2)+circle(522,90,11,night?'#cbfff8':'#0f8090');
  return svg(sky+wire+`<g transform="translate(1044 0) scale(-1 1)">${wire}</g>`+slab(32,trace)+
    slab(13,'url(#layer)')+light(522,118,122)+pulse(on,pen(ink,'M435 144L522 100L609 144L522 188Z',3),3)+float(on,cube,0,-10),
    gradient('sky',night?['#031523','#0c304a']:['#eafcff','#b5dce9'])+
    gradient('glass',['#9dfcffff','#009db888'])+gradient('layer',night?['#147c96','#07233e']:['#81cbe2','#11778c'])+
    gradient('glow',['#87fff599','#33e7f000'],true));
}

function river(night,on) {
  const dark=night?'#10222d':'#1c4946',fog=night?'#a7cfd1a0':'#fff6debc';
  const peak=(x,y,width,height,col)=>`<g transform="translate(${x} ${y}) scale(${width} ${height})">`+
    path(col,'M-84 192L-61 154L-48 98L-29 86L-17 37L-8 39L-5 5L4 0L13 18L25 27L30 77L47 80L57 126L75 162L86 192Z')+
    path('#fbf3d928','M4 0L8 47L2 63L15 106L3 97L-6 115L-2 53L-6 41L-12 86L-17 37L-8 39L-5 5Z')+
    pen('#ffeac454','M14 20L17 53L26 90L21 83L28 116M-25 79L-38 125L-51 157M38 90L40 115L51 144')+'</g>';
  const pine=path(dark,'M690 242Q685 196 645 160L638 135L624 111L616 134L584 122L559 149L607 144L621 154L609 166L579 170L591 176L632 174L642 169L679 239Z')+
    path(dark,'M591 124Q585 113 606 113Q600 107 618 107Q617 93 640 97L646 102Q668 97 684 112Q683 115 642 117L631 131ZM526 151Q534 131 561 133Q589 119 604 144L563 148L536 153ZM569 170Q593 151 611 166L624 167L620 171Z');
  const boat=path(dark,'M379 231Q423 237 470 229L458 238L403 240ZM411 231L413 222Q422 213 445 218L451 232L439 232L434 222L421 222L419 232Z')+
    pen(dark,'M404 234L403 216L397 209M388 217L418 240',2)+circle(402,211,4,dark)+circle(425,227,3,'#e58935');
  return svg(sky+circle(475,73,38,night?'#ffeed2':'#d0593a')+
    peak(263,67,1,.8,night?'#486584':'#b2c6ad')+peak(350,41,1.2,.96,night?'#587287':'#abc3b0')+
    peak(537,82,.7,.7,night?'#568292':'#9db8a8')+peak(590,66,.8,.9,night?'#486b80':'#799c92')+
    peak(700,13,1.4,1.1,night?'#274463':'#577f73')+peak(790,52,.8,1,night?'#305170':'#729782')+
    peak(324,101,.9,.55,night?'#39546d':'#6c9990')+
    float(on,path(fog,'M260 98L440 95L520 101L364 106ZM309 142L604 129L557 145L436 141ZM462 173L688 161L818 167Z'),-40,3,24)+
    box(0,163,840,60,'url(#fog)')+float(on,birds(dark),29,-11,16)+
    many(24,i=>box(267+Math.floor(325*mix(i)),221+i*2,6+i,1,fog))+float(on,boat,19,-1,20)+
    path(dark,'M553 280L617 252L638 228L729 223L774 164L840 143V280Z')+pine,
    gradient('sky',night?['#132f4b','#5a8495','#122e46']:['#e8dfc0','#fff3d8','#c2d4c1'])+
    gradient('fog',night?['#547f8e00','#527887']:['#fff3d800','#eeeacc']));
}
function city(night,on) {
  const cyan=night?'#58ebff':'#2776a0',rose=night?'#f65da4':'#cc514d',dark=night?'#131733':'#294769';
  const lights=night?['#adacf6','#ffdaa7','#39c7ed','#eb6fab']:['#aec7d8','#fee3a9','#f8e8d1'];
  const towers=many(19,i=>{
    const x=i*46,y=76+Math.floor(mix(i+3)*97);
    const shade=night?['#2c2d56','#373c73','#29273e']:['#758da4','#517294','#798da2'];
    const col=lights[i%lights.length];
    return box(x,y,44,195-y,shade[i%3])+box(x+9,y-6,21,6,dark)+box(x+2,y,2,195-y,dark)+
      many(4,j=>pen(col,`M${x+8+j*9} ${y+6}V188`,2).replace('/>',` stroke-dasharray="${2+j} ${3+i%4} 2 8 6 10"/>`))+
      (i%3===0?box(x+37,y,3,180-y,rose):'');
  });
  const tower=box(535,64,48,124,dark)+box(542,51,34,17,dark)+pen(dark,'M554 26V59M560 47V59',3)+
    pen(cyan,'M540 71V176M546 71V176M552 71V176M558 71V176',2)+pen(rose,'M568 71H580V119H568Z',2)+
    many(4,i=>box(571,79+i*10,6,4,rose))+pulse(on,circle(554,26,3,rose),3);
  const reflection=many(58,i=>box(270+Math.floor(mix(i)*570),205+Math.floor(75*mix(i+32)),23-i%18,1+i%3,lights[i%lights.length]+'aa'));
  const bridge=pen(dark,'M267 192H840M441 193V126M469 193V126M438 133H472',6)+
    pen(dark,'M293 191Q405 183 441 128M469 128Q517 193 662 185Q765 171 788 127',2)+
    many(10,i=>pen(dark,`M${475+i*12} ${137+i*(10-i*.54)}V192`,1.6))+pen(rose,'M327 187H840',2);
  const car=path(cyan,'M282 185H324L321 182H288Z')+circle(322,182,3,'#fff');
  // 同一条雨带沿斜线按 144 个单位平移铺满画面，重播时位置连续。
  const drops=many(28,i=>pen('#ecf8ff73',`M${Math.floor(1000*mix(i))-48} ${Math.floor(144*mix(i+5))}l-4 16`,1.5));
  const rain=many(4,i=>`<use href="#drops" transform="translate(${72-i*36} ${144*i-288})"/>`);
  return svg(sky+light(456,146,197)+towers+tower+box(0,192,840,88,'url(#bay)')+
    float(on,reflection,10,-2)+bridge+`<g>${car}${on?'<animateTransform attributeName="transform" type="translate" from="-90 0" to="570 0" dur="7s" repeatCount="indefinite"/>':' '}</g>`+
    box(748,3,92,277,dark)+box(688,18,52,113,dark)+pen(rose,'M692 21H736V127H692Z',3)+
    box(704,38,18,5,cyan)+box(704,48,18,5,cyan)+circle(713,92,10,rose)+
    `<g>${rain}${on?'<animateTransform attributeName="transform" type="translate" from="0 0" to="-36 144" dur="1.8s" repeatCount="indefinite"/>':''}</g>`,
    '<g id="drops">'+drops+'</g>'+gradient('sky',night?['#090d27','#995184','#296eaf']:['#7f9fbb','#cdeff9','#f8d7b9'])+
    gradient('glow',['#ffe7c09a','#ffe7c000'],true)+gradient('bay',night?['#4957a7','#101530']:['#73869e','#36537c']));
}
function field(night,on) {
  const tree=night?'#173c44':'#577f39';
  const flowers=many(23,i=>{
    const x=222+Math.floor(mix(i)*624), y=210+Math.floor(67*mix(i+9)),r=2+i%3;
    return pen(tree,`M${x} ${y}q-4 24 2 74`,2)+
      many(5,j=>circle(x+Math.round(r*Math.cos(1.257*j)),y+Math.round(r*Math.sin(1.257*j)),r*.78,night?'#b6d8cc':'#fffcd8'))+
      circle(x,y,r*.68,'#efb64b');
  });
  const turbine=path('#fff5cb','M503 194L510 97H518L525 194Z')+
    `<g>${many(3,i=>`<path fill="#fff9df" d="M512 97L509 67L514 31L517 97Z" transform="rotate(${120*i} 514 97)"/>`)}${on?'<animateTransform attributeName="transform" type="rotate" from="0 514 97" to="360 514 97" dur="20s" repeatCount="indefinite"/>':''}</g>`+circle(514,97,5,tree);
  return svg(sky+light(437,77,107)+circle(437,77,28,night?'#ffffdb':'#fff3aa')+
    (night?pulse(on,stars(66,'#fffadc'),4):float(on,path('#fffef1cf','M258 76Q278 56 303 60Q325 16 372 64Q393 58 415 76ZM530 125Q544 112 589 116Q622 80 653 114L709 125Z'),48,-2,26))+
    path(night?'#557588':'#b5cca4','M0 154Q239 82 471 180Q654 48 840 153V280H0Z')+
    path(night?'#295357':'#83b470','M0 196Q132 136 387 182T840 145V280H0Z')+turbine+
    many(9,i=>path(tree,`M${601+i*17} 184l9 -${41+i%4*8}l9 60Z`))+
    path(night?'#205153':'#c0d874','M0 234C256 167 400 206 593 177S761 152 840 175V280H0Z')+
    path(night?'#3e7376':'#fbe196','M566 181Q388 202 526 220Q625 223 576 280H522Q618 232 520 226Q365 201 566 181Z')+
    path(night?'#14373e':'#80a748','M0 205Q370 180 520 267Q717 219 840 174V280H0Z')+
    float(on,flowers,3,2,5),gradient('sky',night?['#102744','#459798','#deba72']:['#6fc7cf','#e4f6dc','#fff8bd'])+
    gradient('glow',['#ffe5a891','#ffefa500'],true));
}

function consoleView(night,on) {
  const ink=night?'#57ffa3':'#006c46';
  const base=night?'#041a14':'#d7f4d8';
  const mesh=many(15,i=>pen(ink,`M${i*82-120} 280L470 155`))+
    many(7,i=>pen(ink,`M0 ${176+i*i*3}H840`));
  const screen=box(383,51,230,132,base)+pen(ink,'M383 51H613V183H383ZM383 73H613',2)+
    many(3,i=>circle(399+i*12,62,2.5,ink))+
    pen(ink,'M403 93L418 105L403 117M427 116H446M405 142H471M405 155H439M455 155H504M484 142H531',3)+
    pulse(on,box(454,94,12,23,ink),1.6);
  return svg(box(0,0,840,280,base)+`<g opacity=".48">${mesh}</g>`+stars(45,ink)+
    pen(ink,'M0 150H240V125H270V108H304V128H330V139H382M610 142H641V123H662V111H679V93H716V118H751V154H840',2)+screen+
    box(0,0,840,280,'url(#dots)'),
    `<pattern id="dots" width="4" height="4" patternUnits="userSpaceOnUse">${box(0,0,4,1,ink+'28')}</pattern>`);
}
function lighthouse(night) {
  const ink=night?'#eee':'#1e1e1e',base=night?'#121212':'#fafafa';
  const hatch='url(#hatch)';
  return svg(box(0,0,840,280,base)+circle(479,112,85,hatch)+circle(479,112,75,base)+
    circle(479,112,58,hatch)+birds(ink)+
    many(16,i=>pen(ink,`M${237+i%4*28} ${173+i*7}q44 -8 70 0t83 0t113 0t263 0`,i%3?1:2))+
    path(ink,'M357 280L379 231L429 218L475 178L532 166L570 159L611 184L641 198L689 260L729 280Z')+
    path(base,'M487 182L516 168L552 171L588 201L546 180L517 176L498 193L421 232Z')+
    many(10,i=>pen(base,`M${453+i*17} ${240-i%4*10}l-20 24`,1.4))+
    path(ink,'M496 179L508 81H536L545 179ZM500 64L522 47L544 64Z')+
    pen(ink,'M522 58V31M498 82H547M505 66H540V80H505Z',3)+
    path(base,'M500 173L511 88H529L530 173Z')+box(514,65,6,18,ink)+
    box(521,115,4,11,ink)+box(510,145,10,28,ink)+
    pen(ink,'M500 71L315 57M500 77L327 88M547 72L706 57M547 77L705 83'),
    `<pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse">${pen(ink,'M0 0L5 5',1.5)}</pattern>`);
}
function magazine(night,on) {
  const ink=night?'#ffe2c0':'#23252a',base=night?'#242127':'#fbefdb';
  const paper=night?'#43363e':'#f6e4c4',red='#df5033';
  return svg(box(0,0,840,280,base)+circle(516,120,121,red)+
    `<g transform="rotate(-13 460 145)">${box(344,45,222,266,ink)+box(333,40,222,266,paper)}`+
    pen(ink,'M351 61H540M351 177H540M351 182H540M351 278H540',2)+
    path(ink,'M357 166V157H367V84H357V74H393L419 133L445 74H477V84H468V157H477V166H430V157H441V103L412 166H403L377 105V157H388V166Z')+
    box(489,78,49,88,red)+circle(514,109,18,paper)+
    many(9,i=>pen(ink,`M353 ${195+i*8}H432M444 ${195+i*8}H538`,2))+'</g>'+
    float(on,`<g transform="rotate(24 635 140)">${box(583,56,105,174,ink)}${many(6,i=>pen(paper,`M596 ${73+i*11}H675`,4))}${circle(635,174,37,red)}${circle(635,174,12,paper)}</g>`,-4,7,10)+
    pen(ink,'M743 20V258M752 20V258M794 30H812M803 20V40'));
}
const painters={plain:white,scope:observatory,prism:circuit,jade:river,rain:city,meadow:field,shell:consoleView,eink:lighthouse,press:magazine};
function illustration(id,night=false,motion=false) {
  return painters[id](night,motion);
}
// 独立装饰层，用户照片不会被编码到分享文件。停用动画则只输出静态标记。
function seasonArt(season,night=false,motion=false) {
  if(!['spring','summer','autumn','winter'].includes(season)) return '';
  const summer=season==='summer', snow=season==='winter';
  const pieces=many(snow?47:21,i=>{
    const x=Math.floor(815*mix(i)),y=Math.floor(279*mix(i+9)),s=0.6+i%5*.18;
    const shape=summer ? light(0,0,13)+circle(0,0,2,night?'#ffffab':'#f2af30'):
      snow ? circle(0,0,2.8,'#fff')+pen('#bedfff','M-6 0H6M-3 -5L3 5M-3 5L3 -5',1.3):
      season==='spring'?path(i%2?'#f595ae':'#ffd5df','M0 8C-7 0 -5 -9 -2 -8L0 -5L3 -8C7 -6 4 4 0 8Z'):
      path(i%2?'#d87624':'#e9b339','M0 8Q-10 1 1 -10L5 -5Q8 0 0 8Z')+pen('#a64f28','M-1 10L1 -5');
    const movement=!motion?'':summer?
      `<animateTransform attributeName="transform" type="translate" values="0 0;16 -32;-8 -9;0 0" dur="${7+i%8}s" begin="-${i}s" repeatCount="indefinite"/><animate attributeName="opacity" values=".1;1;.1" dur="${3+i%5}s" repeatCount="indefinite"/>`:
      `<animateTransform attributeName="transform" type="translate" values="-24 -18;21 68;0 152;39 216;21 304" begin="-${(y/13).toFixed(1)}s" dur="${12+i%9}s" repeatCount="indefinite"/>`;
    return `<g transform="translate(${x} ${motion&&!summer?0:y})"><g>${movement}<g transform="rotate(${i*97}) scale(${s.toFixed(1)})">${shape}</g></g></g>`;
  });
  return svg(pieces,gradient('glow',[night?'#f5ff91c0':'#ffe667de','#fff2a600'],true));
}
export { collections, illustration, seasons, seasonFor, seasonArt, activity };
