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
  41592: {title:'Nature Methods', issns:['1548-7105','1548-7091']},
  41590: {title:'Nature Immunology', issns:['1529-2916','1529-2908']},
  41594: {title:'Nature Structural & Molecular Biology', issns:['1545-9985','1545-9993']},
  41559: {title:'Nature Ecology & Evolution', issns:['2397-334X']},
  41477: {title:'Nature Plants', issns:['2055-0278']},
  41593: {title:'Nature Neuroscience', issns:['1546-1726','1097-6256']},
  42255: {title:'Nature Metabolism', issns:['2522-5812']},
  43587: {title:'Nature Aging', issns:['2662-8465']},
  43018: {title:'Nature Cancer', issns:['2662-1347']},
  41576: {title:'Nature Reviews Genetics', issns:['1471-0064','1471-0056']},
  41580: {title:'Nature Reviews Molecular Cell Biology', issns:['1471-0080','1471-0072']},
  41579: {title:'Nature Reviews Microbiology', issns:['1740-1534','1740-1526']},
  41577: {title:'Nature Reviews Immunology', issns:['1474-1741','1474-1733']},
  41583: {title:'Nature Reviews Neuroscience', issns:['1471-0048','1471-003X']},
  42003: {title:'Communications Biology', issns:['2399-3642']},
  41540: {title:'npj Systems Biology and Applications', issns:['2056-7189']},
  41522: {title:'npj Biofilms and Microbiomes', issns:['2055-5008']},
  41591: {title:'Nature Medicine', issns:['1546-170X','1078-8956']},
  41596: {title:'Nature Protocols', issns:['1754-2189','1750-2799']},
  44358: {title:'Nature Reviews Biodiversity', issns:['3005-0677']},
  43246: {title:'Communications Materials', issns:['2662-4443']},
  41524: {title:'npj Computational Materials', issns:['2057-3960']},
  41699: {title:'npj 2D Materials and Applications', issns:['2397-7132']},
  41535: {title:'npj Quantum Materials', issns:['2397-4648']},
  41529: {title:'npj Materials Degradation', issns:['2397-2106']},
  44296: {title:'npj Materials Sustainability', issns:['2948-1775']},
  41528: {title:'npj Flexible Electronics', issns:['2397-4621']},
  44306: {title:'npj Spintronics', issns:['2948-2119']},
  44310: {title:'npj Nanophotonics', issns:['2948-216X']},
  44455: {title:'npj Metamaterials', issns:['3059-3727']},
  44456: {title:'npj Energy Materials', issns:['3059-3735']},
  44431: {title:'npj Soft Matter', issns:['3059-3263']},
  41427: {title:'NPG Asia Materials', issns:['1884-4057','1884-4049']},
  41570: {title:'Nature Reviews Chemistry', issns:['2397-3358']},
  44286: {title:'Nature Chemical Engineering', issns:['2948-1198']},
  42004: {title:'Communications Chemistry', issns:['2399-3669']},
  41428: {title:'Polymer Journal', issns:['1349-0540','0032-3896']},
  41467: {title:'Nature Communications', issns:['2041-1723']},
  41598: {title:'Scientific Reports', issns:['2045-2322']},
};

// 学科选刊互不重叠，单刊独立收录。选刊范围不代表整个 Nature 专题。
export const natureSources = {
  'Nature': {path:'nature', codes:[41586]},
  'Nature Chemistry': {path:'nchem', codes:[41557]},
  'Nature 药物发现': {path:'nrd', codes:[41573]},
  'Nature 生命科学': {key:'life', path:'subjects/biological-sciences', fields:[11,13,24,28],
    codes:[41588,41556,41587,41564,41592,41590,41594,41559,41477,41593,42255,43587,43018,41576,41580,41579,41577,41583,42003,41540,41522,41591,41596,44358]},
  'Nature 材料科学': {key:'materials', path:'subjects/materials-science', fields:[25],
    codes:[41563,41565,41578,43246,41524,41699,41535,41529,44296,41528,44306,44310,44455,44456,44431,41427]},
  'Nature 化学研究': {key:'chemistry', path:'subjects/chemistry', fields:[16,15],
    codes:[44160,41929,41589,41570,44286,42004,41428]},
};

// 综合刊只按 OpenAlex 的文章主学科补充，不将整刊归入某一学科。
export const multidisciplinary=[41467,41598];

export function natureRecord(value) {
  if (typeof value!=='string') return null;
  const match=value.match(/^(?:https:\/\/www\.nature\.com\/articles\/|10\.1038\/)([sd](\d{5})-\d{3}-\d{5}-[0-9a-z])$/i);
  if (!match) return null;
  const code=Number(match[2]), journal=natureJournals[code];
  if (!journal) return null;
  const suffix=match[1].toLowerCase();
  return {code,journal,doi:'10.1038/'+suffix,url:'https://www.nature.com/articles/'+suffix};
}
