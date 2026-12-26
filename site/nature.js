// 数据采集和读者界面共用同一份期刊表。键为 10.1038/s 或 d 后的五位期刊编号。
// 每一行的首个 ISSN 为电子刊号，其后是纸刊号（如有）。
export const natureJournals = {
  41586: {title:'Nature', issns:['1476-4687','0028-0836']},
  41557: {title:'Nature Chemistry', issns:['1755-4349','1755-4330']},
  41573: {title:'Nature Reviews Drug Discovery', issns:['1474-1784','1474-1776']},
  41588: {title:'Nature Genetics', issns:['1546-1718','1061-4036']},
  41556: {title:'Nature Cell Biology', issns:['1476-4679','1465-7392']},
  41587: {title:'Nature Biotechnology', issns:['1546-1696','1087-0156']},
  41564: {title:'Nature Microbiology', issns:['2058-5276']},
  41563: {title:'Nature Materials', issns:['1476-4660','1476-1122']},
  41565: {title:'Nature Nanotechnology', issns:['1748-3395','1748-3387']},
  41578: {title:'Nature Reviews Materials', issns:['2058-8437']},
  44160: {title:'Nature Synthesis', issns:['2731-0582']},
  41929: {title:'Nature Catalysis', issns:['2520-1158']},
  41589: {title:'Nature Chemical Biology', issns:['1552-4469','1552-4450']},
};

// 学科选刊互不重叠，单刊独立收录。选刊范围不代表整个 Nature 专题。
export const natureSources = {
  'Nature': {path:'nature', codes:[41586]},
  'Nature Chemistry': {path:'nchem', codes:[41557]},
  'Nature 药物发现': {path:'nrd', codes:[41573]},
  'Nature 生命科学': {path:'subjects/biological-sciences', codes:[41588,41556,41587,41564]},
  'Nature 材料科学': {path:'subjects/materials-science', codes:[41563,41565,41578]},
  'Nature 化学研究': {path:'subjects/chemistry', codes:[44160,41929,41589]},
};

export function natureRecord(value) {
  if (typeof value!=='string') return null;
  const match=value.match(/^(?:https:\/\/www\.nature\.com\/articles\/|10\.1038\/)([sd](\d{5})-\d{3}-\d{5}-[0-9a-z])$/i);
  if (!match) return null;
  const code=Number(match[2]), journal=natureJournals[code];
  if (!journal) return null;
  const suffix=match[1].toLowerCase();
  return {code,journal,doi:'10.1038/'+suffix,url:'https://www.nature.com/articles/'+suffix};
}
