// 只保存一个直连配置。密钥、地址、模型名一起认证，解锁后不能换地址复用。
// 口令从不落盘。迭代次数和算法由版本决定，不接受本机存储提供的算法配置。
const encoder = new TextEncoder();
const base64 = bytes => btoa(String.fromCharCode(...bytes));
const bytes = value => Uint8Array.from(atob(value), c=>c.charCodeAt(0));
const context = encoder.encode('infodiff/connection/1');

async function derive(password, salt) {
  if (password.trim().length < 12) throw new Error('口令至少 12 个字符');
  const seed = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:600000, hash:'SHA-256'},
    seed, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}

export async function seal(service, password) {
  const data=encoder.encode(JSON.stringify(service));
  if (data.length>16384) throw new Error('配置过长');
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:context},
    await derive(password,salt), data);
  return JSON.stringify({v:1,salt:base64(salt),iv:base64(iv),data:base64(new Uint8Array(encrypted))});
}

export async function unseal(raw, password) {
  if (!raw || raw.length>24000) throw new Error('无法读取密文');
  const box=JSON.parse(raw);
  const salt=bytes(box.salt), iv=bytes(box.iv);
  if (box.v!==1 || salt.length!==16 || iv.length!==12) throw new Error('格式错误');
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:context},
    await derive(password,salt), bytes(box.data));
  return JSON.parse(new TextDecoder().decode(data));
}

export const presets = {
  deepseek:{name:'DeepSeek',base:'https://api.deepseek.com',model:'deepseek-chat'},
  gemini:{name:'Gemini',base:'https://generativelanguage.googleapis.com/v1beta/openai',model:'gemini-3.6-flash'},
  custom:{name:'自定义',base:'',model:''}
};

export function validBase(value) {
  if (typeof value!=='string' || value.length>2048 || !/^https:\/\//i.test(value) ||
    /[\s\\?#]/.test(value)) return '';
  try {
    const u=new URL(value);
    if (u.username || u.password) return '';
    return u.href.replace(/\/+$/,'');
  } catch { return ''; }
}

export function directService(data) {
  if (!data || typeof data.kind!=='string' || !Object.hasOwn(presets,data.kind)) return null;
  const {kind,model,key}=data, preset=presets[kind];
  const base=validBase(data.base);
  if (!base || (preset.base && preset.base!==base) ||
      typeof model!=='string' || !model.trim() || model.length>150 ||
      typeof key!=='string' || !/^[!-~]{1,4096}$/.test(key)) return null;
  return {kind,name:preset.name,base,model,key};
}

// v14 可能同时留有两种服务。只有用户选择导入时才解析，不向地址发送请求。
export function legacyServices(connection, dskey) {
  const result=[];
  try {
    const old=directService(JSON.parse(connection));
    if (old) result.push({...old,slots:['connection']});
  } catch { /* 纯文本的 local / worker 设置不包含直连密钥 */ }
  const ds=directService({kind:'deepseek', ...presets.deepseek,key:dskey});
  if (ds) {
    const existing=result.find(s=>s.kind==='deepseek' && s.key===ds.key);
    if (existing) existing.slots.push('dskey');
    else result.push({...ds,slots:['dskey']});
  }
  return result;
}
