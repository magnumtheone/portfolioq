import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://davidwawina.site';
const PREFIX = 'cms-';
const START = '<!-- CMS_BLOG_CARDS_START -->';
const HOME_START = '<!-- CMS_HOME_CARDS_START -->';
const HOME_END = '<!-- CMS_HOME_CARDS_END -->';
const MARKER = '<!-- Généré par David CMS. Éditer la source JSON, pas ce HTML. -->\n';
const END = '<!-- CMS_BLOG_CARDS_END -->';
const URL_START = '<!-- CMS_BLOG_URLS_START -->';
const URL_END = '<!-- CMS_BLOG_URLS_END -->';
export const escapeHtml = x => String(x).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const safeUrl = (url, image=false) => {
  if(typeof url !== 'string' || !url.trim() || /[\u0000-\u001f<>"'\\]/.test(url))return '';
  if(image){
    // Decap stores a relative public_folder to resolve its in-memory assets.
    // Convert only trusted uploads into root-relative encoded URL paths.
    if(url.startsWith('images/'))url='/'+url;
    if(!url.startsWith('/images/blog/cms/'))return '';
    const parts=url.slice(1).split('/');
    let decoded;
    try {decoded=parts.map(decodeURIComponent)} catch{return ''}
    if(decoded.some(x=>!x||x==='.'||x==='..'||/[/\\\u0000-\u001f<>"']/.test(x)))return '';
    if(!/\.(?:png|jpe?g|webp|gif)$/i.test(decoded.at(-1)))return '';
    return '/'+decoded.map(encodeURIComponent).join('/');
  }
  if(/\s/.test(url))return '';
  if(/^\/[^/]/.test(url)&&!url.includes('..'))return url;
  if(/^#[A-Za-z0-9_-]+$/.test(url))return url;
  try {const u=new URL(url);return ['https:','http:','mailto:'].includes(u.protocol)?url:''}catch{return ''}
};

function imageRef(raw){const match=raw.trim().match(/^(.+?)(?:\s+"([^"]*)")?$/);return match?{url:safeUrl(match[1],true),title:match[2]||''}:{url:'',title:''};}
export function inline(text) {
  // Process limited inline markdown as tokens; all literal content is escaped.
  const pattern = /!\[([^\]\n]*)\]\(([^)\n]+)\)|\[([^\]\n]+)\]\(([^)\n]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_|`([^`\n]+)`/g;
  let result='', cursor=0;
  for(const m of text.matchAll(pattern)){
    result+=escapeHtml(text.slice(cursor,m.index)); cursor=m.index+m[0].length;
    if(m[1]!==undefined){const image=imageRef(m[2]); result+=image.url?'<img src="'+escapeHtml(image.url)+'" alt="'+escapeHtml(m[1])+'"'+(image.title?' title="'+escapeHtml(image.title)+'"':'')+' loading="lazy" style="max-width:100%;height:auto">':escapeHtml(m[1]);}
    else if(m[3]!==undefined){const u=safeUrl(m[4]);result+=u?'<a href="'+escapeHtml(u)+'" rel="noopener noreferrer">'+escapeHtml(m[3])+'</a>':escapeHtml(m[3]);}
    else if(m[5]!==undefined||m[6]!==undefined) result+='<strong>'+escapeHtml(m[5]??m[6])+'</strong>';
    else if(m[7]!==undefined||m[8]!==undefined) result+='<em>'+escapeHtml(m[7]??m[8])+'</em>';
    else result+='<code>'+escapeHtml(m[9])+'</code>';
  }
  return result+escapeHtml(text.slice(cursor));
}

export function markdown(body) {
  const out=[], lines=body.replace(/\r\n?/g,'\n').split('\n'); let paragraph=[],list=null,code=null;
  function flush(){if(paragraph.length){out.push('<p>'+inline(paragraph.join(' '))+'</p>');paragraph=[];} if(list){out.push('</'+list+'>');list=null;}}
  for(const line of lines){
    if(code!==null){if(/^\s*```/.test(line)){out.push('<pre><code>'+escapeHtml(code.join('\n'))+'</code></pre>');code=null;}else code.push(line);continue;}
    if(/^\s*```/.test(line)){flush();code=[];continue;}
    if(!line.trim()){flush();continue;}
    const h=line.match(/^(#{1,6})\s+(.+)$/), ul=line.match(/^\s*[-*+]\s+(.+)$/),ol=line.match(/^\s*\d+\.\s+(.+)$/);
    if(h){flush();const level=Math.min(6,Math.max(2,h[1].length));out.push('<h'+level+'>'+inline(h[2])+'</h'+level+'>');}
    else if(ul||ol){if(paragraph.length)flush();const kind=ul?'ul':'ol';if(list!==kind){if(list)out.push('</'+list+'>');list=kind;out.push('<'+list+'>');}out.push('<li>'+inline((ul||ol)[1])+'</li>');}
    else if(/^>\s?/.test(line)){flush();out.push('<blockquote class="highlight-box">'+inline(line.replace(/^>\s?/,''))+'</blockquote>');}
    else if(/^\s*(?:---+|\*\*\*+)\s*$/.test(line)){flush();out.push('<hr>');}
    else{if(list)flush();paragraph.push(line);}
  }
  if(code!==null)out.push('<pre><code>'+escapeHtml(code.join('\n'))+'</code></pre>');
  flush();return out.join('\n');
}

function requireText(x,key,max){ if(typeof x[key]!=='string'||!x[key].trim()||x[key].length>max)throw new Error('Champ invalide : '+key);return x[key].trim();}
export function validate(slug,p){
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>100)throw new Error('Identifiant article invalide : '+slug);
  const title=requireText(p,'title',200),description=requireText(p,'description',350),author=requireText(p,'author',160),category=requireText(p,'category',100),body=requireText(p,'body',150000),alt=requireText(p,'image_alt',200);
  const image=safeUrl(requireText(p,'image',300),true);if(!image)throw new Error('Image JPG/PNG/WebP/GIF interne requise');
  const date=requireText(p,'date',50);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw new Error('Date invalide');
  return {slug,title,description,author,category,body,alt,image,date,url:BASE+'/blog/'+PREFIX+slug+'.html'};
}
const dateText=p=>new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'UTC'}).format(new Date(p.date+'T12:00:00Z'));
const minutes=p=>Math.max(1,Math.ceil(p.body.trim().split(/\s+/).length/180));
const isDavid=name=>new Set(['david mbula wawina','david wawina mbula','david m. wawina','david mbula','david wawina']).has(name.trim().replace(/\s+/g,' ').toLowerCase());
export function renderArticle(p,template){
  const entries={TITLE:p.title,DESCRIPTION:p.description,AUTHOR:p.author,CATEGORY:p.category,ALT:p.alt,IMAGE:p.image,IMAGE_URL:BASE+p.image,URL:p.url,DATE:dateText(p),ISO_DATE:p.date,READ_TIME:minutes(p),YEAR:new Date().getFullYear()};
  const authorDisplay=isDavid(p.author)
    ? '<a class="post-author" href="/#about" title="À propos de David Mbula Wawina">'+escapeHtml(p.author)+'</a>'
    : escapeHtml(p.author);
  const jsonLd=JSON.stringify({'@context':'https://schema.org','@type':'BlogPosting',headline:p.title,description:p.description,datePublished:p.date,url:p.url,image:BASE+p.image,author:{'@type':'Person',name:p.author,...(isDavid(p.author)?{url:BASE+'/#about'}:{})}}).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
  const output=template.replace(/\{\{([A-Z_]+)\}\}/g,(token,key)=>key==='BODY'?markdown(p.body):key==='AUTHOR_DISPLAY'?authorDisplay:key==='JSONLD'?jsonLd:Object.hasOwn(entries,key)?escapeHtml(entries[key]):(()=>{throw Error('Variable inconnue '+token)})());
  return MARKER+output;
}
export function card(p){
  const url='/blog/'+PREFIX+p.slug+'.html';
  return '<article class="blog-card" data-cms-article="'+escapeHtml(p.slug)+'"><div class="blog-card-meta"><time datetime="'+p.date+'">'+escapeHtml(dateText(p))+'</time><span>'+minutes(p)+' min de lecture</span></div><h2><a href="'+url+'">'+escapeHtml(p.title)+'</a></h2><p>'+escapeHtml(p.description)+'</p><span class="blog-card-link" aria-hidden="true">Lire l’article ↗</span></article>';
}
export function homeCard(p){
  const url='/blog/'+PREFIX+p.slug+'.html';
  return '<article class="blog-card reveal" data-cms-article="'+escapeHtml(p.slug)+'"><div class="blog-card-meta"><span>'+escapeHtml(dateText(p).toUpperCase())+'</span><span>'+minutes(p)+' MIN</span></div><h3><a href="'+url+'">'+escapeHtml(p.title)+'</a></h3><p>'+escapeHtml(p.description)+'</p><a href="'+url+'">Lire l’article <span aria-hidden="true">↗</span></a></article>';
}
export function replaceRegion(input,start,end,content){const a=input.indexOf(start),b=input.indexOf(end);if(a<0||b<a||input.indexOf(start,a+1)>=0||input.indexOf(end,b+1)>=0)throw Error('Marqueurs absents ou dupliqués : '+start);return input.slice(0,a)+start+'\n'+content+(content?'\n':'')+input.slice(b);}
export async function generate(root,io=fs){
  const folder=path.join(root,'content/blog'),dest=path.join(root,'blog'),template=await io.readFile(path.join(root,'cms/article-template.html'),'utf8');
  const files=(await io.readdir(folder)).filter(n=>n.endsWith('.json')).sort();
  const articles=await Promise.all(files.map(async n=>validate(n.slice(0,-5),JSON.parse(await io.readFile(path.join(folder,n),'utf8')))));
  articles.sort((a,b)=>b.date.localeCompare(a.date)||a.slug.localeCompare(b.slug));
  const indexPath=path.join(dest,'index.html'),homePath=path.join(root,'index.html'),sitemapPath=path.join(root,'sitemap.xml');
  const index=replaceRegion(await io.readFile(indexPath,'utf8'),START,END,articles.map(card).join('\n      '));
  const home=replaceRegion(await io.readFile(homePath,'utf8'),HOME_START,HOME_END,articles.slice(0,2).map(homeCard).join(''));
  const sitemap=replaceRegion(await io.readFile(sitemapPath,'utf8'),URL_START,URL_END,articles.map(p=>'  <url><loc>'+escapeHtml(p.url)+'</loc><lastmod>'+p.date+'</lastmod><changefreq>monthly</changefreq></url>').join('\n'));
  // Validate all content and referenced assets and protect existing pages before any write.
  const rendered=articles.map(p=>({filename:PREFIX+p.slug+'.html',html:renderArticle(p,template)}));
  for(const p of articles){
    const assets=new Set([p.image]);
    for(const m of p.body.matchAll(/!\[[^\]\n]*\]\(([^)\n]+)\)/g)){const u=imageRef(m[1]).url;if(!u)throw Error('Image dans le texte invalide : '+p.slug);assets.add(u);}
    for(const u of assets){const target=path.join(root,...u.slice(1).split('/').map(decodeURIComponent));const st=await io.stat(target);if(!st.isFile())throw Error('Image introuvable : '+u);}
  }
  const existing=await io.readdir(dest),valid=new Set(rendered.map(p=>p.filename));
  for(const p of rendered){if(existing.includes(p.filename)&&!(await io.readFile(path.join(dest,p.filename),'utf8')).startsWith(MARKER))throw Error('Page existante protégée : '+p.filename);}
  for(const p of rendered)await io.writeFile(path.join(dest,p.filename),p.html);
  // Only a page previously generated by this CMS may be removed; legacy and other pages remain untouched.
  for(const n of existing){if(!n.startsWith(PREFIX)||!n.endsWith('.html')||valid.has(n))continue;const f=path.join(dest,n);if((await io.readFile(f,'utf8')).startsWith(MARKER))await io.unlink(f);}
  await io.writeFile(indexPath,index);await io.writeFile(homePath,home);await io.writeFile(sitemapPath,sitemap);
  console.log('Articles du journal générés par le CMS : '+articles.length);return articles.length;
}
if(import.meta.url.startsWith('file:')&&process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await generate(path.resolve(process.argv[2]||'.'));
