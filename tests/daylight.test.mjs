import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults,nightAt,validSchedule,nextMinute} from '../site/daylight.js';
import {settings, preset} from '../site/appearance.js';
import {atlasArt} from '../site/atlas.js';
import {sceneArt} from '../site/artwork.js';
import {vistaArt} from '../site/cosmos.js';

const at=(h,m,s=0,ms=0)=>new Date(2026,11,14,h,m,s,ms);
test('昼夜按本地分钟切换，覆盖一天内每分钟与跨零点作息',()=>{
  const reverse={...defaults,dayStart:'21:55',nightStart:'04:03'};
  for(let i=0;i<1440;i++) {
    const now=at(Math.floor(i/60),i%60);
    assert.equal(nightAt(defaults,true,now),i<390||i>=1110);
    assert.equal(nightAt(reverse,false,now),i>=243&&i<1315);
  }
  assert.equal(nextMinute(at(6,29,59,999)),1);
  assert.equal(nextMinute(at(0,0)),60000);
});
test('关闭定时后独立跟随系统或手动明暗，旧版偏好不会被覆盖',()=>{
  for(const mode of ['light','dark','system']) {
    const user=settings({name:'ink',mode});
    assert.equal(user.scheduled,false);
    for(const dark of [false,true]) {
      assert.equal(nightAt(user,dark,at(21,30)),mode==='system'?dark:mode==='dark');
    }
  }
  assert.equal(preset().scheduled,true);
  const custom={scheduled:true,dayStart:'09:15',nightStart:'20:05',motion:false};
  for(const name of ['classic','sakura']) {
    const d=settings({name,...custom});
    for(const [k,v] of Object.entries(custom)) assert.equal(d[k],v);
    assert.equal(nightAt(d,true,at(20,4)),false);
    assert.equal(nightAt(d,false,at(20,5)),true);
  }
});
test('异常时间、相同时间、非法配置与空值安全恢复',()=>{
  for(const dayStart of ['18:30','24:00','7:04','07:60',null,[],{},'']) {
    const d={...defaults,dayStart};
    assert.equal(validSchedule(d),false);
    assert.equal(settings(d).dayStart,defaults.dayStart);
  }
  assert.equal(settings({scheduled:'false'}).scheduled,false);
});
for(const k of ['atlas','orbit','pixel','sunset','ink','ocean','sakura']) {
  test(k+' 昼夜与动静四种组合均可独立生成，关闭后不包含任何动画',()=>{
    const make=(night,motion)=>k==='atlas'?atlasArt(night,motion):
      ['orbit','pixel','sunset'].includes(k)?vistaArt(k,night,motion):sceneArt(k,night,motion);
    assert.notEqual(make(false,false),make(true,false));
    for(const night of [true,false]) {
      const still=make(night,false), moving=make(night,true);
      assert.doesNotMatch(still,/<animate|@keyframes|<set\b/);
      assert.match(moving,/<animate|@keyframes/);
      for(const svg of [still,moving]) {
        assert.match(svg,/<svg[^>]+xmlns="http:\/\/www.w3.org\/2000\/svg"/);
        assert.doesNotMatch(svg,/<script|<image\b|<foreignObject|href=["']https?:/i);
        assert.equal(decodeURIComponent(encodeURIComponent(svg)),svg);
      }
    }
  });
}
