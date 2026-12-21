// 旧快照和首次断网启动的备选样本。联网抓取到任一原榜时，整榜替代对应样本。
export const reference = {
  arenaChinese:{
    title:'LMArena · 中文对话',source:'LMArena',date:'2026-12-18',sample:true,
    url:'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/text_style_control/latest',
    metric:'score',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',
    items:[
      ['Gemini 4 Argon (High)','Google',1586.49,3581],
      ['Gemini 4 Carbon (High)','Google',1580.78,1011],
      ['GPT-6.3 Astra (Max)','OpenAI',1578.19,312],
      ['Gemini 4 Hydrogen (xHigh)','Google',1574.76,909],
      ['Claude Fable 5.1 (Max)','Anthropic',1568.22,2082],
      ['Gemini 4 Neon (xHigh)','Google',1564.55,1060],
      ['Claude Opus 5.5 (High)','Anthropic',1563.91,2062],
      ['Claude Fable 5 (High)','Anthropic',1555.57,3282],
      ['Claude Fable 5.2 (Max)','Anthropic',1553.73,792],
      ['Claude Opus 5 (High)','Anthropic',1549.24,5755],
    ].map(([name,company,score,votes],i)=>({name,company,score,votes,rank:i+1,country:'美国',purpose:'中文对话'}))
  },
  summaryConsistency:{
    title:'摘要事实一致性',source:'Vectara · HHEM',date:'2026-11-30',sample:true,
    url:'https://github.com/vectara/hallucination-leaderboard',metric:'score',unit:'%',license:'Apache-2.0',
    licenseUrl:'https://github.com/vectara/hallucination-leaderboard/blob/main/LICENSE',
    items:[
      ['antgroup/finix_s1_32b',1.8,99.5,172.4],
      ['openai/gpt-5.4-nano-2026-03-17',3.1,100,144.4],
      ['google/gemini-2.5-flash-lite',3.3,99.5,95.7],
      ['microsoft/Phi-4',3.7,80.7,120.9],
      ['meta-llama/Llama-3.3-70B-Instruct-Turbo',4.1,99.5,64.6],
      ['deepseek-ai/DeepSeek-V4.1-Flash',4.2,99.9,108.2],
      ['snowflake/snowflake-arctic-instruct',4.3,62.7,81.4],
      ['google/gemma-3-12b-it',4.4,97.4,89.7],
      ['mistralai/mistral-large-2411',4.5,99.9,85.0],
      ['qwen/qwen3-8b',4.8,99.9,83.6],
    ].map(([name,hallucination,answerRate,avgWords],i)=>({name,company:name.split('/')[0],
      score:+(100-hallucination).toFixed(1),rank:i+1,hallucination,answerRate,avgWords,purpose:'摘要一致性'}))
  }
};

// 用发布者给出的层数、KV 头数、原生上下文和 GGUF 仓库文件大小。未发布的量化档留空。
// https://qwenlm.github.io/blog/qwen3/ · 各尺寸的权重与文件树链接附在卡片内。
const qwen=[
  ['0.6',0.6,28,null,639446688],
  ['1.7',1.7,28,null,1834426016],
  ['4',4,36,2497280256,4280404704],
  ['8',8.2,36,5027783488,8709518112],
  ['14',14.8,40,9001752960,15698533728],
  ['32',32.8,64,19762149024,34817718912]
];

export const hardware={
  title:'文本模型 · 本地部署',source:'Qwen · 官方模型卡与 GGUF',date:'2026-12-21',
  url:'https://qwenlm.github.io/blog/qwen3/',metric:'catalog',
  items:qwen.map(([size,billions,layers,q4,q8])=>{
    const name='Qwen3-'+size+'B', hfId='Qwen/'+name;
    return {name,company:'Alibaba',country:'中国',hfId,open:true,params:billions+'B',billions,
      arch:'稠密 Transformer · GQA',layers,kvHeads:8,headDim:128,contextLength:32768,
      purpose:'中文对话 / 写作 / 推理 / 编程',url:'https://huggingface.co/'+hfId,
      weightsUrl:'https://huggingface.co/'+hfId+'-GGUF/tree/main',
      license:'Apache-2.0',releaseDate:'2025-04-29',task:'text',variants:{Q4_K_M:q4,Q8_0:q8}};
  })
};
