import test from "node:test";
import assert from "node:assert/strict";
import { fetchSteam } from "../steam.mjs";

const now = new Date("2026-12-12T15:59:00Z");
const later = new Date("2026-12-12T16:01:00Z");
const game = (id, extra) => ({ id, name: "游戏" + id, ...extra });
function store(price = 7450) {
  return {
    specials: { items: [game(1, { final_price:price, original_price:14900, discount_percent:50 })] },
    new_releases: { items: [game(2), game(3)] },
    coming_soon: { items: [game(4, { final_price:0 }), game(5)] },
  };
}
const load = options => fetchSteam({read:async () => store(), now, ...options});
const offline = async () => { throw new Error("offline"); };
const brief = () => ({items:[{topic:"新游", overview:"预告", sources:[1]}]});

test("商店数据去重，区分占位、免费、限免、非人民币和有效价格，兼容多类日期", async () => {
  const fixture = store();
  fixture.specials.items.push(game(1), game(0), null, game(6, {final_price:100, currency:"USD"}));
  fixture.coming_soon.items.push(
    game(7, {is_free:true, final_price:0, release_date:{date:"即将推出"}}),
    game(8, {original_price:200, final_price:0, discount_percent:100, release_date:later.getTime() / 1000}),
    game(9, {final_price:-1, discount_percent:101, release_date:{coming_soon:true}}),
  );
  const data = await load({read:async () => fixture});
  assert.deepEqual(data.specials.map(it => it.price), [74.5,null]);
  const [pending,,free,sale,invalid] = data.comingSoon;
  assert.equal(pending.price,null);
  assert.equal(free.free,true);
  assert.equal(free.release,"即将推出");
  assert.equal(sale.price,0);
  assert.equal(sale.original,2);
  assert.equal(sale.discount,100);
  assert.equal(sale.release,"2026-12-13");
  assert.deepEqual([invalid.price,invalid.discount,invalid.release],[null,null,""]);
});

test("新品或特价单独故障时仅回退该栏，即将推出单独更新也会写入", async () => {
  const previous = await load();
  const read = async () => ({specials:{items:[{}]}, new_releases:{items:[]}, coming_soon:{items:[game(55)]}});
  const data = await load({read, previous, now:later});
  assert.deepEqual(data.specials,previous.specials);
  assert.deepEqual(data.newReleases,previous.newReleases);
  assert.equal(data.comingSoon[0].appid,55);
  assert.equal(data.updatedAt,later.toISOString());
  assert.equal(data.stale,true);
  assert.match(data.note,/特价沿用旧版.*新品沿用旧版/);
  assert.equal((await load({previous:data})).stale,false);
});

test("全部失败保留时间和同日简报，跨日不生成旧数据简报，移除以前公开的账号", async () => {
  const previous = await load({generate:brief});
  previous.myGames = {steamId:"old-account", games:[]};
  const same = await load({read:offline,previous});
  assert.equal(same.stale,true);
  assert.equal(same.myGames,null);
  assert.ok(same.brief);
  let calls = 0;
  const next = await load({read:offline,previous:same,now:later,generate:() => { calls++; }});
  assert.equal(next.updatedAt,now.toISOString());
  assert.deepEqual(next.specials,previous.specials);
  assert.equal(next.brief,null);
  assert.equal(calls,0);
});

test("模型失败仍更新价格，无效引用不入库且下次可重试", async () => {
  const previous = await load({generate:brief});
  const read = async () => store(3000);
  const failed = await load({previous,read,generate:offline});
  assert.equal(failed.specials[0].price,30);
  assert.equal(failed.brief,null);
  assert.match(failed.note,/简报/);
  const bad = await load({previous:failed,read,generate:() => ({items:[{topic:"x",overview:"y",sources:[999]}]})});
  assert.equal(bad.brief,null);
  assert.ok((await load({previous:bad,read,generate:brief})).brief);
});

test("实际游戏新闻参与简报，非游戏新闻变动可复用，商店变价或北京时间跨日重算", async () => {
  const sub = {id:"esports", name:"赛事 / 新游 / 行业", items:[{title:"赛事预告",url:"https://example.org/"}]};
  const other = {name:"财经", items:[{title:"财经新闻"}]};
  const categories = [{name:"娱乐",subs:[sub,other]}];
  let calls = 0, prompt;
  const generate = (_, text) => {
    calls++;
    prompt = text;
    return {items:[{topic:"新游",overview:"新闻",sources:[1,"1",99]},{overview:"无标题",sources:[2]}]};
  };
  const initial = await load({categories,generate});
  assert.match(prompt,/赛事预告/);
  assert.doesNotMatch(prompt,/财经新闻|¥0\b/);
  assert.equal(initial.brief.items.length,1);
  assert.deepEqual(initial.brief.items[0].sources.map(s => s.url),["https://example.org/"]);
  other.items[0].title = "变动";
  await load({categories,generate,previous:initial});
  assert.equal(calls,1);
  const read = async () => store(6000);
  const changed = await load({categories,generate,read,previous:initial});
  assert.equal(calls,2);
  await load({categories,generate,read,previous:changed,now:later});
  assert.equal(calls,3);
});

test("即使传入旧配置或抓取失败，公开任务也不请求或保留个人库",async()=>{
  const previous={myGames:{games:[{name:'私人样例'}]}};
  for(const fail of [false,true]){
    const calls=[];
    const data=await load({previous,steamId:'private-account',steamKey:'private-key',read:async url=>{
      calls.push(url);
      if(fail)throw Error('offline');
      return store();
    }});
    assert.equal(data.myGames,null);
    assert.doesNotMatch(JSON.stringify(data),/私人样例|private-account|private-key/);
    assert.equal(calls.length,1);
    assert.ok(calls[0].startsWith('https://store.steampowered.com/api/featuredcategories/'));
  }
});

test("模型中断只从本轮有效栏目和游戏报道整理直读，保留原始时间和出处，不继承旧价或私人记录",async()=>{
  const previous=await load({generate:brief});
  previous.myGames={games:[{name:"私人项目",playtime:17}]};
  const items=[
    {title:"原文",titleZh:"测试作品发布新版本",summaryZh:"开发团队公布了下一次更新的计划和主要内容",source:"游戏甲",url:"https://example.net/a"},
    {title:"广告消息不该出现",summary:"这是一条被使用的广告消息不该出现",source:"游戏乙",url:"https://example.net/b"},
    {title:"危险地址内容",summary:"这条链接故意没有使用可点击的网址",source:"游戏丙",url:"javascript:void(0)"},
  ];
  const sub={id:"esports",name:"赛事",items};
  const categories=[{name:"公开",subs:[sub,{...sub,stale:true}]}];
  const d=await load({read:async()=>({new_releases:{items:[game(9,{final_price:5000})]}}),
    previous,categories,generate:offline});
  const b=d.sourceBrief;
  assert.equal(d.brief,null);assert.ok(d.stale);assert.equal(d.myGames,null);
  assert.equal(b.method,"sources");assert.equal(b.asOf,d.updatedAt);
  assert.ok(b.items.length===2&&b.items.every(i=>i.sources.length>0));
  assert.match(b.items[0].overview,/游戏9.*¥50/);
  assert.equal(b.items[1].topic,items[0].titleZh);
  assert.equal(b.items[1].sources[0].url,items[0].url);
  assert.doesNotMatch(JSON.stringify(b),/游戏1|私人项目|广告消息|危险地址|javascript:|playtime|¥74/);
});

test("未启用模型仍有简报，来源直读不会占用 AI 复用标记，恢复后用新结果",async()=>{
  const d=await load({});
  assert.equal(d.sourceBrief.items.length,3);
  assert.match(d.sourceBrief.items[0].overview,/降价 50%/);
  assert.doesNotMatch(d.sourceBrief.items[2].overview,/¥0|免费/);
  const news=await load({generate:brief,previous:d});
  assert.ok(news.brief?.items.length);assert.ok(!news.sourceBrief);
  const cached=await load({read:offline,previous:d,now:later});
  assert.equal(cached.sourceBrief.asOf,d.updatedAt);
  assert.equal((await load({read:offline})).sourceBrief,null);
});

test("同轮此前模型调用全失败时使用直读，只有一次失败或已恢复则不阻止调用",async()=>{
  const {gameWriter}=await import('../steam.mjs');
  const config=(calls,failed,enabled=true)=>({generate:brief,stats:{calls,failed},enabled});
  assert.equal(gameWriter(config(3,3)),null);
  assert.equal(gameWriter(config(0,0,false)),null);
  assert.equal(gameWriter(config(1,1)),brief);
  assert.equal(gameWriter(config(2,1)),brief);
  assert.equal(gameWriter(config(0,0)),brief);
});
