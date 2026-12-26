import {esc,external} from './ui.js?v=30';

const repo='https://github.com/wuge1481/infodiff';
const feedbackUrl=''; // 仅自有、已启用的 HTTPS 表单，参见 docs/FEEDBACK.md。
const projects=[
 ['来源与修复','推荐公开订阅、报错空榜或反馈链接失效。附上原站和栏目名称。','source.yml'],
 ['核实与翻译','指出原文与摘要的差异、可能误配的事件或翻译问题。','correction.yml'],
 ['模型数据','带上模型版本、评测日期、公开原榜及可复现的评分口径。','model.yml'],
 ['分享方案','分享主题、阅读布局或关键词文件。上传前请检查其中的个人偏好。','share.yml'],
 ['功能与组件','讨论你的想法，提交模块、测试或自托管改进。','feature.yml']
];
export function community(){
  return `<header class="fx-mast panel"><div><small class="fx-kicker">共建  /  INFODIFF</small><h1>一起完善信息差</h1>
    <p>免费阅读，开放贡献。所有提交由你在 GitHub 核对后发出，本站不会自动发帖。</p></div>
    ${external(repo,'源代码 ↗','fx-link')}</header>
    <div class="fx-grid">${projects.map(([title,body,file])=>`<article class="panel fx-box"><h2>${esc(title)}</h2><p>${esc(body)}</p>
      ${external(repo+'/issues/new?template='+file,'填写'+esc(title)+'提案 ↗','fx-link')}</article>`).join('')}
      <section class="panel fx-box"><h2>安全问题请私下提交</h2>
      <p>GitHub 私密报告需要登录，维护者可见你的账号。请勿公开粘贴密钥、Cookie 或用户资料。</p>
      ${external(repo+'/security/advisories/new','私密报告 ↗','fx-link')}
      ${feedbackUrl.startsWith('https://')?external(feedbackUrl,'无需登录的反馈表单 ↗','fx-link'):''}</section></div>
      <div class="fx-box panel"><h2>试用社区方案</h2>
      <p>下载示例后，到 <a href="#desk">工作台</a> 导入分享方案。这里的 JSON 只包含预定义栏目或关键词，不会执行第三方代码。主题文件在「外观与背景」中导入。</p>
      <div class="fx-tabs"><button class="fx-link" data-fx="planSample">开发者布局 ↓</button><button class="fx-link" data-fx="keywordSample">科技关注词 ↓</button>
      ${external(repo+'/issues?q=is%3Aissue+%22%5B%E5%88%86%E4%BA%AB%5D%22','更多分享 ↗','fx-link')}</div></div>
      <div class="fx-tabs">${[['CONTRIBUTING.md','贡献指南'],['PRIVACY.md','隐私'],['SOURCES.md','数据出处'],['LICENSE','AGPL-3.0-only']].map(([path,title])=>external(repo+'/blob/main/'+path,title+' ↗','fx-link')).join('')}</div>`;
}
