// 发布状态与单源健康分开报告。输出只来自固定榜名、数字、HTTP 状态码。
import {currentV2} from './site/consensus-v2.js';

export function rankWarning(message) {
  const [label,cause]=String(message).split('，',2);
  return /^HTTP [45]\d\d$/.test(cause)?label+'（'+cause+'）':label;
}

export function rankHealth(data,previous) {
  const panel=currentV2(data);
  const before=previous&&!previous.stale?currentV2(previous):null;
  const counts=v=>v.active.length+' 源 / '+v.reference+' 参照 / '+v.ranked.length+' 入榜';
  const warnings=[];
  if(!data?.boards?.benchGecko&&panel.sources.some(s=>s.key==='benchlm'&&s.reason))
    warnings.push('BenchGecko 未取得有效快照，本期不计入');
  for(const source of panel.sources) {
    if(source.reason)warnings.push(source.label+' 未计入（'+source.reason+'）');
  }
  if(!panel.ranked.length)warnings.push('v2 可比模型不足，已暂停排名');
  if(before&&(panel.reference<before.reference*.75||panel.ranked.length<before.ranked.length*.75))
    warnings.push('样本减少超过 25%（'+counts(before)+' → '+counts(panel)+'）');
  const switched=before&&before.active.join()!==panel.active.join();
  const message='AI 总榜 v2 · '+counts(panel)+' · '+panel.active.join(', ')+
    (switched?' · 计分来源变化，请分期比较':'');
  return {message,warnings};
}
