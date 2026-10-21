import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {enhanceSeoGeoHTML,enhanceSeoGeoSitemap} from '../seo-geo-build.mjs';
const origin='https://xn--3e0bz50b1zcyxat54c.com';
const sha=s=>createHash('sha256').update(s).digest('hex');
function fixture(body=true){
 const url=origin+'/test/';
 const graph={'@context':'https://schema.org','@graph':[{'@type':'EducationalOrganization','@id':origin+'/#organization',name:'국영수학원.com',url:origin+'/'},{'@type':'WebPage','@id':url+'#webpage',url,description:'기존 설명입니다.'},{'@type':'LocalBusiness','@id':origin+'/branch/#center',name:'확인된 등록명',address:{streetAddress:'확인된 주소'}}]};
 const source='<html lang="ko"><head><link rel="canonical" href="'+url+'"><meta property="og:image" content="'+origin+'/photo.jpg"><script type="application/ld+json">'+JSON.stringify(graph)+'</script></head><body><main><h1>기존 제목</h1><section id="courses"><p>기존 수강 안내입니다.</p></section><img src="/body.jpg" width="500" height="800"><img src="/map.jpg" width="700" height="500"><iframe src="about:blank" data-kakao-src="/map.htm"></iframe><img src="/photo.jpg" width="800" height="600"></main></body></html>';
 const at=source.indexOf('</section>'),operations=body?[{start:at,end:at,after:'<nav data-seo-geo="20261021"><a href="/guide/">관련 공부 방법</a></nav>'}]:[];
 const c={version:'20261021',origin,date:'2026-10-21',style:'/style.css',pages:{'test/index.html':{inputSha256:sha(source),canonical:url,primaryId:url+'#webpage',parentId:origin+'/#webpage',role:'enrollment',sections:[{id:'courses',title:'수강 안내'}],citations:[],operations}}};
 return {source,c};
}
test('keeps body prose and image/map sequence while adding reviewed links and consistent entities',()=>{
 const {source,c}=fixture();const result=enhanceSeoGeoHTML(source,'test/index.html',c).html;
 assert.equal(result.match(/<body>[\s\S]*<\/body>/)[0].replace(/<nav data-seo-geo="20261021">[\s\S]*?<\/nav>/,''),source.match(/<body>[\s\S]*<\/body>/)[0]);
 assert.equal(result.match(/<meta property="og:image"[^>]*>/)[0],source.match(/<meta property="og:image"[^>]*>/)[0]);
 const graph=JSON.parse(result.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
 assert.equal(graph[0].name,'와와학습코칭센터');assert.equal(graph[2].name,'확인된 등록명');
 assert.equal(graph.filter(x=>x['@type']==='WebSite').length,1);
 assert.equal(graph[1].description,'기존 설명입니다.');
 assert.equal(enhanceSeoGeoHTML(result,'test/index.html',c).html,result);
});
test('rejects an unreviewed baseline or overlapping edits',()=>{
 const {source,c}=fixture();assert.throws(()=>enhanceSeoGeoHTML(source+' ','test/index.html',c),/input differs/);
 c.pages['test/index.html'].operations.push({...c.pages['test/index.html'].operations[0],end:source.length});
 assert.throws(()=>enhanceSeoGeoHTML(source,'test/index.html',c),/Overlapping/);
});
test('leaves non-target pages byte-identical and changes lastmod only for body edits',()=>{
 const {source,c}=fixture();assert.equal(enhanceSeoGeoHTML(source,'404.html',c).html,source);
 const xml='<urlset><url><loc>'+origin+'/test/</loc><lastmod>2026-10-17</lastmod></url><url><loc>'+origin+'/other/</loc><lastmod>2026-09-29</lastmod></url></urlset>';
 const after=enhanceSeoGeoSitemap(xml,c);assert.ok(after.includes('2026-10-21'));assert.ok(after.includes('2026-09-29'));
 c.pages['test/index.html'].operations=[];assert.equal(enhanceSeoGeoSitemap(xml,c),xml);
});
