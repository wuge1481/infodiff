import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collections, illustration, seasonFor, seasonArt, activity} from '../site/scenes.js';
import {preset, settings, exportLook, importLook} from '../site/appearance.js';

test('四季只依设备当地月份，经典版与关闭状态均无装饰',()=>{
  const auto={...preset('jade'),season:'auto'};
  const expected=['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'];
  for(let month=0;month<12;month++) {
    const date=new Date(2026,month,1,0,0);
    assert.equal(seasonFor(auto,date),expected[month]);
    assert.equal(seasonFor({...auto,season:'winter'},date),'winter');
    assert.equal(seasonFor({...auto,name:'classic'},date),'off');
  }
  assert.equal(seasonFor(preset()),'off');
  assert.equal(settings({name:'ink',season:['auto']}).season,'off');
});

test('封面与季节独立控制，后台、低功耗和系统减少动态优先',()=>{
  const look=settings({...preset('meadow'),season:'spring'});
  const still={motion:false,seasonal:false};
  assert.deepEqual(activity(look,false,false),{motion:true,seasonal:true});
  assert.deepEqual(activity({...look,motion:false}),{motion:false,seasonal:true});
  assert.deepEqual(activity({...look,seasonMotion:false}),{motion:true,seasonal:false});
  assert.deepEqual(activity({...look,cover:'photo'}),{motion:false,seasonal:true});
  for(const change of [{eco:true},{name:'eink'},{name:'classic'}]) assert.deepEqual(activity({...look,...change}),still);
  assert.deepEqual(activity(look,true,false),still);
  assert.deepEqual(activity(look,false,true),still);
  assert.equal(activity(look,false,false).motion,true);
});

test('各风格的昼夜场景可离线生成，电子墨水和静态版无动画',()=>{
  assert.equal(Object.keys(collections).length,9);
  for(const k of Object.keys(collections)){
    assert.notEqual(illustration(k,true),illustration(k,false));
    assert.equal(preset(k).cover,k);
    for(const night of [false,true]) {
      const still=illustration(k,night,false);
      const moving=illustration(k,night,true);
      assert.doesNotMatch(still,/<animate|@keyframes|<set\b/);
      if(k==='eink') assert.equal(moving,still);
      else assert.match(moving,/<animate/);
      for(const image of [still,moving]) {
        assert.match(image,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
        assert.doesNotMatch(image,/NaN|Infinity|undefined|<script|<image\b|<foreignObject|href=["']https?:/i);
        assert.equal(decodeURIComponent(encodeURIComponent(image)),image);
      }
    }
  }
  assert.equal(seasonArt('off',true,true),'');
  for(const k of ['spring','summer','autumn','winter']) {
    assert.match(seasonArt(k,true,true),/<animate/);
    assert.doesNotMatch(seasonArt(k,true,false),/<animate/);
  }
});

test('主题文件移除本机图片与私密资料，解码时采用接收者的作息与节能偏好',()=>{
  const own={...preset('scope'),season:'summer',cover:'photo',mode:'light',scheduled:true,
    wallpaper:'private photo',motion:true,dayStart:'03:52',token:'private secret'};
  const raw=exportLook(own);
  assert.doesNotMatch(raw,/private|photo|token|wallpaper|03:52|dayStart|scheduled|motion/i);
  const local={...preset('ink'),mode:'dark',scheduled:false,eco:true,motion:false,seasonMotion:false};
  const imported=importLook(raw,local);
  assert.equal(imported.name,'scope');
  assert.equal(imported.cover,'scope');
  assert.equal(imported.season,'summer');
  for(const field of ['mode','scheduled','eco','motion','seasonMotion','dayStart','nightStart']) {
    assert.equal(imported[field],local[field]);
  }
  for(const name of ['classic','atlas','ocean',...Object.keys(collections)]) {
    const file=exportLook(preset(name));
    assert.equal(exportLook(importLook(file)),file);
  }
});

test('拒绝外部资源、额外字段、非法样式、超长或未知版本的外观文件',()=>{
  const pack=JSON.parse(exportLook(preset('prism')));
  for(const obj of [{name:'__proto__'},{name:['jade']},{font:'url(b)'},{cover:'photo'},{cover:'https://example.org'},{accent:'#fff'},{size:501},{round:7.2},{season:'rain'},{worker:'ignored'}]){
    assert.throws(()=>importLook(JSON.stringify({...pack,look:{...pack.look,...obj}})));
  }
  for(const broken of ['null','{}',' '.repeat(8193),JSON.stringify({...pack,version:2}),JSON.stringify({...pack,d:'unused'})]) {
    assert.throws(()=>importLook(broken));
  }
  assert.equal(settings({name:['plain']}).name,'atlas');
});
