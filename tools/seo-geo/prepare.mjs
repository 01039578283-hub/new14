/** Authoring-time review preparation. Run only against the verified production baseline. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseHTML} from '../../image-order-build.mjs';
const root=process.cwd(),pub=path.join(root,'.public-release');
const origin='https://xn--3e0bz50b1zcyxat54c.com',date='2026-10-21';
const sha=s=>createHash('sha256').update(s).digest('hex');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const text=s=>s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
const fileFor=u=>decodeURIComponent(new URL(u,origin).pathname).replace(/^\//,'')+'index.html';
const urls=[...fs.readFileSync(path.join(pub,'sitemap.xml'),'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const crawler=JSON.parse(fs.readFileSync(path.join(root,'crawler-content-review.json'),'utf8'));
const docs=new Map();
function types(v){return Array.isArray(v['@type'])?v['@type']:[v['@type']];}
function nodes(v,out=[]){if(Array.isArray(v))v.forEach(x=>nodes(x,out));else if(v&&typeof v==='object'){if(v['@type'])out.push(v);Object.values(v).forEach(x=>nodes(x,out));}return out;}
const pageType=new Set(['WebPage','CollectionPage','Article','BlogPosting','ContactPage','AboutPage']);
for(const url of urls){
 const name=fileFor(url),source=fs.readFileSync(path.join(pub,name),'utf8').replaceAll('\r\n','\n'),parsed=parseHTML(source);
 if(source.includes('data-seo-geo-build='))throw Error('Prepare requires the protected baseline, not an enhanced output: '+name);
 const schemas=[...source.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m=>nodes(JSON.parse(m[1])));
 const same=u=>{try{return !!u&&new URL(u).origin===origin&&new URL(u).pathname===new URL(url).pathname}catch{return false}};
 const matches=v=>[v.url,v['@id'],typeof v.mainEntityOfPage==='string'?v.mainEntityOfPage:v.mainEntityOfPage?.['@id']].some(same);
 const primary=schemas.find(v=>types(v).includes('WebPage')&&matches(v))||schemas.find(v=>types(v).some(t=>pageType.has(t))&&matches(v));
 const main=parsed.find(n=>n.tag==='main');if(!main||!primary)throw Error('No main or primary schema '+name);
 const h1=parsed.find(n=>n.tag==='h1');
 const doc={name,url,source,parsed,schemas,primary,main,title:text(source.slice(h1.openEnd,h1.closeStart)),local:crawler.pages[name]};
 docs.set(name,doc);
}
const guides=[...docs.values()].filter(d=>/^학습가이드\/[^/]+\/index.html$/.test(d.name));
const guideBySlug=new Map(guides.map(d=>[d.name.split('/')[1],d]));
const branchByName=new Map([...docs.values()].filter(d=>d.local?.kind==='branch').map(d=>[d.local.center,d]));
const ruleSet=[
 ['계산첫오류',/계산|연산|검산/g],['문장제관계표현',/문장제|관계식|문제 해석/g],['표식그래프연결',/함수|그래프|좌표/g],
 ['도형증명근거',/도형|증명|기하/g],['영어소리와글자',/소리|파닉스|알파벳/g],['영어단어꺼내쓰기',/단어|어휘/g],
 ['영어문장뼈대',/문장 구조|문장 성분|주어|동사/g],['영어듣기막힘',/듣기|못 들|발음/g],['영어쓰기조건',/쓰기|영작/g],
 ['국어답안근거',/국어|서술형 답안/g],['비문학문단지도',/문단|비문학|독서/g],['문학표현근거',/문학|작품/g],
 ['개념비교표',/개념 비교|비교표|사회/g],['과학설명적용',/과학|실험|관찰/g],['시험후오답분류',/오답|시험 후/g],
 ['시험2주우선순위',/시험 준비|시험 대비|시험 범위/g],['주간계획표',/계획|플래너|일정/g],
 ['질문만들기',/질문|모르|막힌/g],['간격두고복습',/복습|기억|인출/g],['피드백다시쓰기',/피드백|수정/g],
 ['공부대화시작',/대화|학부모/g],['온라인수업과AI',/인공지능|AI|온라인/g],['추가수업필요판단',/학원 선택|학원 비교|수업 선택/g]
];
function subjectAllowed(slug,d){
 if(!d.local)return true;const ss=d.local.subjects;
 if(/^(?:계산|문장제|표식|도형|수학)/.test(slug))return ss.includes('수학');
 if(/^영어/.test(slug))return ss.includes('영어');
 if(/^(?:국어|비문학|문학|초등읽)/.test(slug))return ss.includes('국어');
 if(/^과학/.test(slug))return ss.includes('과학');return true;
}
function addLinks(d){
 const {source,parsed,main,local}=d;
 const existing=new Set(parsed.filter(n=>n.tag==='a'&&n.attrs.href).map(n=>{try{return fileFor(n.attrs.href)}catch{return ''}}));
 const focus=parsed.filter(n=>/^study-focus-|^learning$|^study-plan$/.test(n.attrs.id||''));
 let query=focus.length?focus.map(n=>text(source.slice(n.openEnd,n.closeStart))).join(' '):d.title;
 const defaults=local?.kind==='branch'?['학원상담질문','상담자료준비']:local?.subjects.includes('수학')||/학습커리큘럼\/.*\/수학\//.test(d.name)?['풀이예시활용','수학기초연결']:local?.subjects.includes('영어')||/학습커리큘럼\/.*\/영어\//.test(d.name)?['영어근거선택','영어문법의미']:['질문만들기','피드백다시쓰기'];
 const ranked=local?.kind==='branch'?[]:ruleSet.map(([slug,re],i)=>({slug,score:[...query.matchAll(re)].length,i})).filter(x=>x.score&&subjectAllowed(x.slug,d)).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.slug);
 const chosen=[];
 for(const slug of [...ranked,...defaults]){
  const g=guideBySlug.get(slug);if(!g||g.name===d.name||existing.has(g.name)||!subjectAllowed(slug,d)||chosen.some(x=>x.file===g.name))continue;
  chosen.push({file:g.name,url:new URL(g.url).pathname,title:g.title});if(chosen.length===2)break;
 }
 const operations=[],related=[];
 let target;
 if(local){
  target=parsed.find(n=>n.tag==='section'&&n.attrs.id==='consultation')||(local.kind==='branch'?parsed.find(n=>n.tag==='section'&&n.attrs.id==='next-step'):null);
  if(chosen.length&&target){
   const description=local.kind==='branch'?'상담에 가져갈 자료를 정리할 때, 필요한 공부 방법을 골라 확인하세요.':local.kind==='study-checklist'?'이 글에서 정리한 답안과 질문을 집에서 다시 확인할 때 활용하세요.':'현재 교재에서 막힌 부분을 찾았다면, 해당 방법을 읽고 직접 해본 기록을 상담에 가져가세요.';
   const value='<nav class="sg-next" aria-label="관련 학습 방법" data-seo-geo="20261021"><p class="sg-label">학습 기록을 남길 때 참고할 방법</p><p>'+description+'</p><ul>'+chosen.map(g=>'<li><a href="'+g.url+'">'+esc(g.title)+'</a></li>').join('')+'</ul></nav>';
   operations.push({start:target.closeStart,end:target.closeStart,after:value});related.push(...chosen);
  }
 }else if(/^선생님찾기\/[^/]+\/index.html$/.test(d.name)){
  const center=d.name.split('/')[1],branch=branchByName.get(center);
  if(branch&&!existing.has(branch.name)){
   const header=parsed.find(n=>n.tag==='section'&&/tc-cta|tc-consult/.test(n.attrs.class||''))||main;
   if(header){
    const value='<nav class="sg-next" aria-label="'+esc(center)+' 수강 정보" data-seo-geo="20261021"><p class="sg-label">'+esc(center)+'의 수강 조건도 함께 확인하세요</p><p>소개에 적힌 지도 방향과 실제 담당 과목·학년은 구분해 확인해야 합니다. 학생의 학년과 희망 과목을 지점 안내표와 대조한 뒤 현재 담당과 시간표를 문의하세요.</p><a href="'+new URL(branch.url).pathname+'#courses">'+esc(center)+' 과목별 안내 학년·운영 조건</a></nav>';
    operations.push({start:header.closeStart,end:header.closeStart,after:value});related.push({url:new URL(branch.url).pathname+'#courses',file:branch.name,title:center+' 과목별 안내 학년·운영 조건'});
   }
  }
 }else if(/^(?:학습가이드|교육정보|학습커리큘럼)\//.test(d.name)&&!types(d.primary).includes('CollectionPage')){
  target=parsed.find(n=>n.tag==='section'&&/^(?:related|related-links)$/.test(n.attrs.id||''))||parsed.filter(n=>n.tag==='section'&&n.start>main.start&&n.end<main.end&&!/source/.test(n.attrs.id||'')&&!/(?:sources|connection)/.test(n.attrs.class||'')).at(-1);
  if(target){
   const parts=[];
   if(d.name.startsWith('학습가이드/')){
    const levels=d.primary.educationalLevel||[];
    for(const stage of ['초등','중등','고등']){
     const name='학습커리큘럼/'+stage+'/index.html',c=docs.get(name);
     if(c&&!existing.has(name)&&(Array.isArray(levels)?levels.some(x=>String(x).includes(stage)):String(levels).includes(stage))){parts.push({file:name,url:new URL(c.url).pathname,title:stage+' 학년·과목별 학습 범위와 수준별 과제'});}
    }
   }else parts.push(...chosen);
   if(parts.length){
    const value='<nav class="sg-next" aria-label="함께 확인할 학습 자료" data-seo-geo="20261021"><p class="sg-label">학교 범위와 직접 해볼 활동을 연결하세요</p><p>학교에서 배우는 내용과 학생이 혼자 해본 결과를 함께 대조하는 참고 자료입니다.</p><ul>'+parts.slice(0,2).map(g=>'<li><a href="'+g.url+'">'+esc(g.title)+'</a></li>').join('')+'</ul></nav>';
    operations.push({start:target.closeStart,end:target.closeStart,after:value});related.push(...parts.slice(0,2));
   }
  }
 }
 return {operations,related};
}
const review={version:'20261021',date,origin,style:'/assets/seo-geo-20261021.css',scope:{canonicalPages:urls.length,bodyPreserved:true,mediaMoved:false},pages:{}};
const report={types:{},bodyPages:0,newLinks:0,teacherUnmatched:[],guideLevels:[],input:'verified production build e1fa1e256cb656c5a7d54740ccdc1265da98bf21'};
for(const d of docs.values()){
 const parts=d.name.split('/'),parentName=parts.length>1?parts.slice(0,-2).join('/')+(parts.length>2?'/':'')+'index.html':null;
 const parent=docs.get(parentName);
 const {operations,related}=addLinks(d);
 const role=d.local?.kind||(parts.length>2?parts[0]+'-detail':parts[0]==='index.html'?'home':'hub');
 const sourceSections=d.parsed.filter(n=>n.tag==='section'&&(n.attrs.id==='sources'||/\b(?:sources|cu-sources|ei-sources)\b/.test(n.attrs.class||'')));
 const citations=[];
 for(const section of sourceSections)for(const a of d.parsed.filter(n=>n.tag==='a'&&n.start>section.start&&n.end<section.end&&/^https:\/\//.test(n.attrs.href||''))){if(new URL(a.attrs.href).origin!==origin&&!citations.includes(a.attrs.href))citations.push(a.attrs.href);}
 const sectionIds=d.parsed.filter(n=>n.tag==='section'&&n.attrs.id&&n.start>d.main.start&&n.end<d.main.end&&n.children.some(c=>c.tag==='h2')&&!/^(?:education-information|learning-curriculum|teacher-introductions|coaching-material|editorial|kakao)/.test(n.attrs.id)).slice(0,5).map(n=>({id:n.attrs.id,title:text(d.source.slice(n.children.find(c=>c.tag==='h2').openEnd,n.children.find(c=>c.tag==='h2').closeStart))}));
 const center=d.local?.center||(parts[0]==='선생님찾기'?parts[1]:null),branch=branchByName.get(center);
 if(parts[0]==='선생님찾기'&&parts.length===3&&!branch)report.teacherUnmatched.push({page:d.url,center,reason:'일치하는 실제 지점명이 없어 다른 지점으로 연결하지 않음'});
 review.pages[d.name]={inputSha256:sha(d.source),canonical:d.url,primaryId:d.primary['@id'],parentId:parent?.primary['@id'],role,centerId:branch?branch.url+'#center':null,citations,sections:sectionIds,operations:operations.sort((a,b)=>b.start-a.start),related};
 report.types[role]=(report.types[role]||0)+1;if(operations.length)report.bodyPages++;report.newLinks+=related.length;
}
fs.writeFileSync(path.join(root,'seo-geo-review.json'),JSON.stringify(review,null,2)+'\n');
fs.writeFileSync(path.join(root,'assets/seo-geo-20261021.css'),'.sg-next{margin:22px 0;padding:18px 20px;border:1px solid #d8e5de;border-radius:12px;background:#f5faf7;color:#243c35;min-width:0}.sg-next .sg-label{font-weight:700;margin:0 0 8px}.sg-next p{margin:8px 0;line-height:1.8}.sg-next ul{margin:10px 0 0;padding-left:22px}.sg-next li{margin:8px 0}.sg-next a{color:#14624e;text-decoration:underline;text-underline-offset:3px;line-height:1.8;overflow-wrap:anywhere}.sg-next a:focus-visible{outline:3px solid #a77316;outline-offset:3px}@media(max-width:600px){.sg-next{padding:16px}.sg-next,.sg-next p,.sg-next a{font-size:16px;line-height:1.85}}\n');
fs.writeFileSync(path.join(root,'tools/seo-geo/review-summary.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,teacherUnmatched:report.teacherUnmatched.length}));
