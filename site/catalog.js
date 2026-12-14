// 逐项核对发布者的模型卡。这里不使用下载量代替能力，也不推定托管价格。
const cards = [
  ['image','Qwen/Qwen-Image','通义千问','中国','文生图 / 海报排字','多模态扩散 Transformer','20B'],
  ['image','Qwen/Qwen-Image-Edit','通义千问','中国','指令修图 / 中英文字编辑','扩散模型 + 视觉语言编码器','20B'],
  ['image','black-forest-labs/FLUX.1-schnell','Black Forest Labs','德国','文生图 / 快速出图','整流流 Transformer','12B'],
  ['image','Tongyi-MAI/Z-Image-Turbo','通义','中国','文生图 / 双语排字','单流扩散 Transformer','6B'],
  ['video','Wan-AI/Wan2.2-TI2V-5B','通义万相','中国','文生视频 / 图生视频 / 720p','稠密扩散模型','5B'],
  ['video','Wan-AI/Wan2.2-I2V-A14B','通义万相','中国','图生视频 / 480p · 720p','混合专家扩散模型','27B · 激活 14B'],
  ['voice','Qwen/Qwen3-TTS-12Hz-1.7B-Base','通义千问','中国','语音合成 / 音色克隆 / 多语言','语音语言模型 · 12 Hz','1.7B'],
  ['voice','hexgrad/Kokoro-82M','hexgrad','','语音合成 / 本地旁白','StyleTTS 2 · ISTFTNet','82M'],
  ['voice','SWivid/F5-TTS','SWivid','','语音合成 / 音色克隆','扩散 Transformer · 流匹配','','CC BY-NC 4.0'],
  ['music','facebook/musicgen-small','Meta','美国','文字配乐 / 音乐生成','自回归 Transformer','300M','CC BY-NC 4.0']
];

const localModels = {
  title:'开放权重 · 创作工具', source:'Hugging Face', url:'https://huggingface.co/models',
  date:'2026-12-14', domain:'local', metric:'catalog',
  description:'按用途整理的模型卡，日期为核对日。权重可下载，运行需要算力。协议指模型权重，商用前请查看原始条款。',
  items:cards.map(([task,id,company,country,purpose,arch,params,license='Apache-2.0'])=>({
    task,name:id.split('/')[1],company,country,arch,purpose,params,license,open:true,hfId:id,
    url:'https://huggingface.co/'+id
  }))
};
export { localModels };
