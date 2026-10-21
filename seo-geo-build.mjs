/** Deterministic, reviewed improvements after the protected media and content passes. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {verifyPublicOutput} from './release-public-verify.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
export const seoGeoContext=root=>JSON.parse(fs.readFileSync(path.join(root,'seo-geo-review.json'),'utf8'));
export function enhanceSeoGeoHTML(source,name,context){
 const info=context.pages[name];if(!info)return {html:source,changed:false};
 if(source.includes('data-seo-geo-build="'+context.version+'"'))return {html:source,changed:false};
 const before=source.replaceAll('\r\n','\n');
 if(hash(before)!==info.inputSha256)throw Error('SEO/GEO input differs from reviewed page: '+name);
 let html=before,last=before.length;
 for(const op of info.operations){
  if(op.end>last||op.start>op.end||op.start<0)throw Error('Overlapping SEO/GEO operation: '+name);
  html=html.slice(0,op.start)+op.after+html.slice(op.end);last=op.start;
 }
 const origin=context.origin,org=origin+'/#organization',website=origin+'/#website';
 const pageTypes=new Set(['WebPage','Article','BlogPosting','CollectionPage','AboutPage','ContactPage']);
 const same=u=>{try{return !!u&&new URL(u).origin===origin&&new URL(u).pathname===new URL(info.canonical).pathname}catch{return false}};
 let websiteSeen=false;
 html=html.replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,(all,json)=>{
  const value=JSON.parse(json);
  function visit(v){
   if(!v||typeof v!=='object')return;if(Array.isArray(v)){v.forEach(visit);return;}
   const types=Array.isArray(v['@type'])?v['@type']:[v['@type']];
   if(v['@id']===org&&types.some(t=>['Organization','EducationalOrganization'].includes(t))){v['@type']='Organization';v.name='와와학습코칭센터';v.alternateName='국영수학원.com';}
   if(types.includes('WebSite')&&v['@id']===website){websiteSeen=true;v.name='와와학습코칭센터';v.alternateName='국영수학원.com';}
   if(types.some(t=>pageTypes.has(t))&&[v.url,v['@id'],typeof v.mainEntityOfPage==='string'?v.mainEntityOfPage:v.mainEntityOfPage?.['@id']].some(same)){
    v.isPartOf=info.parentId&&info.parentId!==website?[{'@id':website},{'@id':info.parentId}]:{'@id':website};
    if(info.sections.length)v.hasPart=info.sections.map(s=>({'@type':'WebPageElement','@id':info.canonical+'#'+s.id,name:s.title}));
    if(info.role==='선생님찾기-detail'&&info.centerId)v.about={'@id':info.centerId};
    if(info.citations.length&&types.some(t=>['Article','BlogPosting'].includes(t)))v.citation=[...new Set([...(Array.isArray(v.citation)?v.citation:v.citation?[v.citation]:[]),...info.citations])];
    if(info.operations.length)v.dateModified=context.date;
   }
   Object.values(v).forEach(visit);
  }visit(value);
  if(!websiteSeen&&value&&typeof value==='object'){
   const node={'@type':'WebSite','@id':website,url:origin+'/',name:'와와학습코칭센터',alternateName:'국영수학원.com',inLanguage:'ko-KR',publisher:{'@id':org}};
   if(Array.isArray(value))value.push(node);else if(Array.isArray(value['@graph']))value['@graph'].push(node);
   else return all.replace(json,JSON.stringify({'@context':'https://schema.org','@graph':[value,node]}));
   websiteSeen=true;
  }
  return all.replace(json,JSON.stringify(value));
 });
 if(info.operations.length)html=html.replace(/<meta\b[^>]*(?:property|name)=["']article:modified_time["'][^>]*>/gi,tag=>tag.replace(/\bcontent=["'][^"']*["']/i,'content="'+context.date+'"'));
 const style=info.operations.length?'<link rel="stylesheet" href="'+context.style+'">':'';
 html=html.replace(/<html\b/i,'<html data-seo-geo-build="'+context.version+'"');
 html=html.replace(/<\/head\s*>/i,style+'$&');
 return {html,changed:html!==source};
}
export function enhanceSeoGeoSitemap(source,context){
 return source.replace(/<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g,(block,loc)=>{
  const name=decodeURIComponent(new URL(loc.replaceAll('&amp;','&')).pathname).replace(/^\//,'')+'index.html';
  if(!context.pages[name]?.operations.length)return block;
  return /<lastmod>/.test(block)?block.replace(/<lastmod>[^<]*<\/lastmod>/,'<lastmod>'+context.date+'</lastmod>'):block.replace('</loc>','</loc><lastmod>'+context.date+'</lastmod>');
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=path.dirname(fileURLToPath(import.meta.url));
 if(!process.argv.includes('--apply-only')){const r=spawnSync(process.execPath,['kakao-directions-build.mjs'],{cwd:root,stdio:'inherit'});if(r.error)throw r.error;if(r.status!==0)process.exit(r.status??1);}
 const context=seoGeoContext(root);let changed=0,body=0;
 for(const name of Object.keys(context.pages)){
  const file=path.join(root,'.public-release',name),result=enhanceSeoGeoHTML(fs.readFileSync(file,'utf8'),name,context);
  if(result.changed){fs.writeFileSync(file,result.html);changed++;if(context.pages[name].operations.length)body++;}
 }
 const sitemap=path.join(root,'.public-release','sitemap.xml');fs.writeFileSync(sitemap,enhanceSeoGeoSitemap(fs.readFileSync(sitemap,'utf8'),context));
 console.log(JSON.stringify({seoGeoPages:changed,bodyPages:body,existingUrlsAndMediaPreserved:true}));
 console.log(JSON.stringify(verifyPublicOutput(root,path.join(root,'.public-release'),{representativePhotos:true,finalFavicon:true,contentQuality:true,kakaoDirections:true,seoGeo:true})));
}
