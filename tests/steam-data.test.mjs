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

test("游戏库跳过冗余详情请求，成功与异常均不公开账号或请求信息", async () => {
  const steamId = "private-account";
  const steamKey = "offline-credential";
  const calls = [];
  const read = async (url, options) => {
    calls.push({url, options});
    if (url.includes("GetOwnedGames")) return {response:{games:[{appid:1,name:"游戏",playtime_forever:90}]}};
    if (url.includes("GetNewsForApp")) return {appnews:{newsitems:[{title:"新动态",date:later.getTime()/1000}]}};
    return store();
  };
  const success = await load({steamId,steamKey,read});
  assert.equal(success.myGames.games[0].news[0].date,"2026-12-13");
  assert.equal(success.myGames.games[0].playtime,1.5);
  assert.equal(calls.length,3);
  const owned = calls.find(call => call.url.includes("GetOwnedGames"));
  assert.equal(owned.options.headers["x-webapi-key"], steamKey);
  assert.equal(owned.options.redirect, "error");
  assert.ok(!new URL(owned.url).searchParams.has("key"));
  assert.ok(calls.every(call => !call.url.includes(steamKey)));
  assert.ok(calls.filter(call => call !== owned).every(call => !JSON.stringify(call).includes(steamKey)));
  assert.doesNotMatch(JSON.stringify(success),/private-account|offline-credential/);
  const failed = await load({steamId,read:async url => {throw new Error("secret:" + url);}});
  assert.ok(failed.myGames.error);
  assert.doesNotMatch(JSON.stringify(failed),/private-account|secret|GetOwnedGames/);
});
