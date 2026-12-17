import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {seal, unseal, legacyServices, directService, presets, validBase} from '../site/vault.js';
import {safeUrl} from '../site/ui.js';
import {makeBoards} from '../site/atlas.js';
import {renderSteam} from '../site/steam.js';

const service={kind:'deepseek',...presets.deepseek,key:'offline-fixture'};
const pass='offline-only-passphrase';
test('本机加密配置每次独立，口令错误、篡改或未知格式不会解锁',async()=>{
  const raw=await seal(service,pass);
  assert.notEqual(raw,await seal(service,pass));
  for (const text of [pass,service.key,service.base,service.model]) assert.equal(raw.includes(text),false);
  assert.deepEqual(await unseal(raw,pass),service);
  await assert.rejects(unseal(raw,'wrong-passphrase'));
  const box=JSON.parse(raw);
  const data=(box.data[0]==='A'?'B':'A')+box.data.slice(1);
  await assert.rejects(unseal(JSON.stringify({...box,data}),pass));
  await assert.rejects(unseal(JSON.stringify({...box,v:2}),pass));
  await assert.rejects(seal(service,'too-short'));
});

test('直连服务固定地址，旧配置只提取可识别记录，重复项可一并迁移',()=>{
  assert.equal(directService({...service,base:'https://other.invalid'}),null);
  assert.equal(directService({...service,kind:'__proto__'}),null);
  assert.equal(directService({...service,key:'line\nbreak'}),null);
  assert.deepEqual(legacyServices('local',''),[]);
  assert.deepEqual(legacyServices(JSON.stringify(service),service.key),[{...service,slots:['connection','dskey']}]);
  const other={kind:'custom',base:'https://other.invalid/v1',key:'offline-other',model:'test'};
  assert.equal(legacyServices(JSON.stringify(other),service.key).length,2);
  assert.equal(legacyServices('invalid',service.key)[0].base,service.base);
  assert.equal(legacyServices(JSON.stringify({...other,base:'http://other.invalid'}),'').length,0);
});

test('直连和外链拒绝夹带账号，Steam 封面限定官方域名',()=>{
  for (const url of ['http://example.org','https://user@example.org','https://a:b@example.org',
      'https://example.org/?','https://example.org/#fragment','https://example.org/?key=test','https://foo\\bar']) {
    assert.equal(validBase(url),'');
  }
  assert.equal(validBase('https://EXAMPLE.org/v1/'),'https://example.org/v1');
  assert.equal(safeUrl('https://user@example.org'),'');
  assert.equal(safeUrl('https://example.org/'),'https://example.org/');
  const html=renderSteam({specials:[{name:'游戏',image:'https://steamstatic.com.other.invalid/a'}]}, {query:'',filter:'all'},()=>'-');
  assert.doesNotMatch(html,/<img/);
  const [board]=makeBoards({schemaVersion:5,boards:{test:{metric:'score',items:[{name:'A',score:30,profile:[{rank:'x'}]}]}}});
  assert.equal(board.items[0].profile,undefined);
});

test('CSP 在资源之前生效，内联脚本须逐个匹配 SHA-256',()=>{
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8').replace(/\r\n?/g,'\n');
  const tag=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(tag && tag.index<html.search(/<(?:script|link)\b/));
  const directives=tag[1].split(';').map(s=>s.trim());
  const policy=directives.find(s=>s.startsWith('script-src '));
  const hashes=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g),
    m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'");
  assert.equal(policy,["script-src 'self'",...hashes].join(' '));
  for (const name of ['object-src','base-uri','frame-src','form-action','script-src-attr']) {
    assert.ok(directives.includes(name+" 'none'"));
  }
  assert.match(html,/name="referrer" content="no-referrer"/);
});
