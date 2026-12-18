const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const CONTENT = path.join(ROOT, 'content', 'articles');
const DOMAIN = 'https://powerandchill.pages.dev';

const esc = (s='') => String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const slugify = (s='') => String(s).toLowerCase().trim().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const fmtShort = d => new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const fmtLong = d => new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
const dateObj = a => { const d=new Date(`${a.date||'1970-01-01'}T${a.time||'00:00'}:00`); return isNaN(d)?new Date(0):d; };
const articleUrl = a => `/articles/${a.slug}`;
const tagUrl = t => `/tags/${slugify(t)}/`;
const categoryUrl = c => `/category/${slugify(c)}/`;
const isTrue = v => v===true || String(v).toLowerCase()==='true' || String(v).toLowerCase()==='yes';
const isDraft = a => isTrue(a.draft);
const articleCategories = a => [...new Set([a.category,a.secondary_category].filter(Boolean))];
function cleanTags(tags){const seen=new Set();return (Array.isArray(tags)?tags:[]).map(t=>String(t).trim()).filter(t=>{const k=t.toLowerCase();if(!t||seen.has(k))return false;seen.add(k);return true;});}

function parseScalar(v){v=v.trim(); if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'"))){try{return v.startsWith('"')?JSON.parse(v):v.slice(1,-1).replace(/''/g,"'");}catch{return v.slice(1,-1)}} if(v==='true')return true;if(v==='false')return false;if(v==='null'||v==='~')return null;return v;}
function parseFrontmatter(raw){
  if(!raw.startsWith('---'))return{data:{},content:raw};
  const end=raw.indexOf('\n---',3);
  if(end<0)return{data:{},content:raw};
  const fm=raw.slice(4,end).replace(/\r/g,'').split('\n');
  const data={};
  let i=0;
  while(i<fm.length){
    const line=fm[i];
    if(!line.trim()){i++;continue;}
    const km=line.match(/^([^:\s][^:]*):\s*(.*)$/);
    if(!km){i++;continue;}
    const key=km[1].trim();
    const value=km[2].trim();
    i++;
    if(/^[>|][+-]?[0-9]?$/.test(value)||/^[>|][0-9]?[+-]?$/.test(value)){
      const style=value[0];
      const block=[];
      while(i<fm.length){
        const next=fm[i];
        if(next.trim()&&!/^\s/.test(next))break;
        block.push(next);
        i++;
      }
      while(block.length&&!block[0].trim())block.shift();
      while(block.length&&!block[block.length-1].trim())block.pop();
      const nonblank=block.filter(x=>x.trim());
      const indent=nonblank.length?Math.min(...nonblank.map(x=>(x.match(/^\s*/)||[''])[0].length)):0;
      const lines=block.map(x=>x.trim()?x.slice(indent):'');
      let text=lines.join('\n');
      if(style==='>')text=text.replace(/([^\n])\n(?!\n)/g,'$1 ');
      data[key]=text.trim();
      continue;
    }
    if(value===''){
      const items=[];
      let j=i;
      while(j<fm.length){
        const item=fm[j].match(/^\s+-\s+(.*)$/);
        if(item){items.push(parseScalar(item[1]));j++;continue;}
        if(!fm[j].trim()){j++;continue;}
        break;
      }
      if(items.length){data[key]=items;i=j;}
      else data[key]='';
      continue;
    }
    data[key]=parseScalar(value);
  }
  return{data,content:raw.slice(end+4).replace(/^\r?\n/,'')};
}
function inlineMarkdown(s){let x=esc(s);x=x.replace(/!\[([^\]]*)\]\(([^)]+)\)/g,'<img src="$2" alt="$1" loading="lazy">');x=x.replace(/\[([^\]]+)\]\(([^)]+)\)/g,'<a href="$2">$1</a>');x=x.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/`([^`]+)`/g,'<code>$1</code>');return x;}
function renderMarkdown(md){const lines=md.replace(/\r/g,'').split('\n');let out=[],para=[],inUl=false,inOl=false;const flush=()=>{if(para.length){out.push(`<p>${inlineMarkdown(para.join(' '))}</p>`);para=[];}};const close=()=>{if(inUl){out.push('</ul>');inUl=false}if(inOl){out.push('</ol>');inOl=false}};for(const line of lines){let m;if(/^###\s+/.test(line)){flush();close();out.push(`<h3>${inlineMarkdown(line.replace(/^###\s+/,''))}</h3>`);continue}if(/^##\s+/.test(line)){flush();close();out.push(`<h2>${inlineMarkdown(line.replace(/^##\s+/,''))}</h2>`);continue}if(/^#\s+/.test(line)){flush();close();out.push(`<h2>${inlineMarkdown(line.replace(/^#\s+/,''))}</h2>`);continue}m=line.match(/^[-*]\s+(.+)/);if(m){flush();if(inOl){out.push('</ol>');inOl=false}if(!inUl){out.push('<ul>');inUl=true}out.push(`<li>${inlineMarkdown(m[1])}</li>`);continue}m=line.match(/^\d+\.\s+(.+)/);if(m){flush();if(inUl){out.push('</ul>');inUl=false}if(!inOl){out.push('<ol>');inOl=true}out.push(`<li>${inlineMarkdown(m[1])}</li>`);continue}if(!line.trim()){flush();close();continue}para.push(line.trim())}flush();close();return out.join('\n');}
function readArticles(){return fs.readdirSync(CONTENT).filter(f=>f.endsWith('.md')).map(file=>{const raw=fs.readFileSync(path.join(CONTENT,file),'utf8'),p=parseFrontmatter(raw),fileSlug=path.basename(file,'.md'),slug=slugify(p.data.slug||fileSlug);return{...p.data,slug,fileSlug,body:p.content,html:renderMarkdown(p.content)}}).sort((a,b)=>dateObj(b)-dateObj(a));}

const themeScript=`<script>(function(){const saved=localStorage.getItem('pc-theme');const preferred=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=saved||preferred;})();</script>`;
function head(title,description,canonical,type='website',schema='',image='/assets/visuals/globe.svg'){return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${canonical}"><link rel="stylesheet" href="/styles.css"><link rel="icon" href="/assets/flavicon2.png"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:type" content="${type}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${DOMAIN}${image}"><meta name="twitter:card" content="summary_large_image">${schema?`<script type="application/ld+json">${schema}</script>`:''}${themeScript}</head><body>`;}
const globalScript=`<script>
const themeBtn=document.querySelector('[data-theme-toggle]');function syncTheme(){if(themeBtn)themeBtn.textContent=document.documentElement.dataset.theme==='dark'?'☀':'☾'}syncTheme();themeBtn?.addEventListener('click',()=>{const n=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=n;localStorage.setItem('pc-theme',n);syncTheme()});
const menuBtn=document.querySelector('[data-menu]'),mobileNav=document.querySelector('.mobile-nav');menuBtn?.addEventListener('click',()=>mobileNav?.classList.toggle('open'));
document.querySelectorAll('[data-back]').forEach(el=>el.addEventListener('click',e=>{e.preventDefault();if(document.referrer&&new URL(document.referrer).origin===location.origin)history.back();else location.href=el.dataset.fallback||'/';}));
const modal=document.getElementById('subscribeModal');document.querySelectorAll('[data-subscribe]').forEach(b=>b.addEventListener('click',()=>modal?.showModal()));document.querySelector('[data-close-subscribe]')?.addEventListener('click',()=>modal?.close());document.getElementById('waitlistForm')?.addEventListener('submit',e=>{e.preventDefault();const email=document.getElementById('waitlistEmail').value.trim();if(!email)return;window.location.href='mailto:editor@powerandchill.example?subject='+encodeURIComponent('Power & Chill newsletter waitlist')+'&body='+encodeURIComponent('Please add '+email+' to the Power & Chill newsletter launch list.');});
</script>`;
function header(){return `<header class="site-header"><div class="shell header-inner">

<a class="wordmark" href="/" aria-label="Power &amp; Chill home">
  <img
    src="/assets/power-and-chill-logo.png"
    alt="Power & Chill"
  >
  <span class="brand-copy">
    <strong>POWER &amp; CHILL</strong>
    <small>NEWS AND INTELLIGENCE ON DATA CENTER POWER &amp; COOLING.</small>
  </span>
</a>
<div class="nav-glass"><nav class="desktop-nav"><a href="/category/cooling/">Cooling</a><a href="/category/power/">Power</a><a href="/category/grid-and-energy/">Grid</a><a href="/insights/">Insights</a><a href="/explainers/">Explainers</a><a href="/about">About</a></nav><a class="nav-search" href="/search/" aria-label="Search">⌕</a></div><div class="header-actions"><button class="theme-pill" data-theme-toggle aria-label="Toggle theme">☾</button><button class="subscribe-btn" data-subscribe>Subscribe</button><button class="icon-btn menu-btn" data-menu aria-label="Menu">☰</button></div></div><nav class="mobile-nav"><a href="/news/">News</a><a href="/category/cooling/">Cooling</a><a href="/category/power/">Power</a><a href="/category/grid-and-energy/">Grid &amp; Energy</a><a href="/category/projects-and-deals/">Projects &amp; Deals</a><a href="/insights/">Insights</a><a href="/explainers/">Explainers</a><a href="/about">About</a><a href="/search/">Search</a></nav></header>${subscribeModal()}`;}
function subscribeModal(){return `<dialog class="subscribe-modal" id="subscribeModal"><button class="modal-close" data-close-subscribe aria-label="Close">×</button><div class="modal-kicker">POWER & CHILL NEWSLETTER</div><h2>Coming soon.</h2><p>Leave your email and we'll let you know when the Power & Chill newsletter launches.</p><form id="waitlistForm"><input id="waitlistEmail" type="email" placeholder="you@example.com" required><button class="primary-btn" type="submit">Notify me</button></form><small>Submitting opens your email app so you can send the request to Power & Chill. We won't use your address for another purpose.</small></dialog>`;}
function footer(){return `<footer class="site-footer"><div class="shell footer-grid"><div><a class="wordmark footer-mark" href="/"><span>POWER &amp; CHILL</span></a><p>Independent coverage of data center power and cooling.</p></div><div class="footer-links"><a href="/about">About</a><a href="/editorial-standards">Editorial Standards</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/contact">Contact</a></div><div class="footer-copy">© 2026 Power & Chill<br>All rights reserved.</div></div></footer>${globalScript}</body></html>`;}
function tagsHtml(tags){const clean=cleanTags(tags);if(!clean.length)return'';return `<div class="article-tags">${clean.map(t=>`<a href="${tagUrl(t)}">${esc(t)}</a>`).join('')}</div>`;}
function trendingTags(articles){const counts=new Map();for(const a of articles){for(const t of cleanTags(a.tags)){const key=t.toLowerCase(),entry=counts.get(key)||{name:t,count:0,recent:0};entry.count++;entry.recent=Math.max(entry.recent,dateObj(a).getTime());counts.set(key,entry);}}return [...counts.values()].sort((a,b)=>b.count-a.count||b.recent-a.recent||a.name.localeCompare(b.name)).slice(0,6).map(x=>x.name);}

function renderHome(articles){const hero=articles.find(a=>isTrue(a.top_story))||articles[0],latest=articles.filter(a=>a.type==='News'&&a.slug!==hero.slug).slice(0,5),sideStories=articles.filter(a=>isTrue(a.supporting_story)&&(a.type==='Insight'||a.type==='Explainer')&&a.slug!==hero.slug).slice(0,3),trending=trendingTags(articles),insight=articles.find(a=>a.type==='Insight')||articles[1],explainer=articles.find(a=>a.type==='Explainer')||articles[2],popular=articles.find(a=>a.featured_home===true||String(a.featured_home).toLowerCase()==='true')||articles.find(a=>a.category==='Power')||articles[3];const schema=JSON.stringify({'@context':'https://schema.org','@type':'NewsMediaOrganization',name:'Power & Chill',url:DOMAIN+'/'});const cats=['All','Cooling','Power','Grid & Energy','Projects & Deals'];
const categoryThumbs = {
  'Cooling': '/assets/visuals/category-cooling.webp',
  'Power': '/assets/visuals/category-power.webp',
  'Grid & Energy': '/assets/visuals/category-grid.webp',
  'Projects & Deals': '/assets/visuals/category-projects.webp'
};
return `${head('Power & Chill | Data Center Power & Cooling News and Intelligence','Independent coverage of the power and cooling technology, projects and deals behind data centers worldwide.',DOMAIN+'/','website',schema,'/assets/visuals/hero2-light.webp')}${header()}<main class="home-main">

<section class="hero-editorial shell">
  <div class="hero-lead">
    <div class="hero-meta">
      <span class="top-story">TOP STORY</span>
      <span>${esc(hero.category||'Business')}</span>
      <span>•</span>
      <span>${fmtShort(hero.date).toUpperCase()}</span>
    </div>
    <h1>${esc(hero.title)}</h1>
    <p>${esc(hero.meta_description||'The latest consequential development in data center power and cooling, with the context that matters.')}</p>
    <a class="primary-btn" href="${articleUrl(hero)}">Read the full story <b>→</b></a>
  </div>
  <div class="hero-side-stories">
    ${sideStories.map(a=>`
      <a class="hero-side-story" href="${articleUrl(a)}">
        <div>
          <span>${esc(a.type)} · ${esc(a.category||'Business')}</span>
          <h3>${esc(a.title)}</h3>
          <small>${fmtShort(a.date)}</small>
        </div>
        <b>→</b>
      </a>
    `).join('')}
  </div>
</section>

<section class="discovery shell"><form class="home-search" action="/search/"><span>⌕</span><input name="q" aria-label="Search" placeholder="Search articles, technologies, companies, regions..."><kbd>/</kbd></form><div class="filter-row"><div class="chips">${cats.map((c,i)=>`<a class="chip ${i===0?'active':''}" href="${i===0?'/news/':categoryUrl(c)}">${c}</a>`).join('')}</div><span class="global-pill">◎ &nbsp; Global⌄</span></div></section>
<section class="news-grid shell"><div class="glass-panel latest-panel"><div class="panel-title"><h2><span class="panel-icon">◉</span> Latest News</h2><a href="/news/">View all →</a></div><div class="latest-list">${latest.map((a,i)=>`<a class="latest-row" href="${articleUrl(a)}"><time>${esc(a.time||'--:--')}</time><img src="${categoryThumbs[a.category] || '/assets/visuals/category-default.webp'}" alt=""><strong>${esc(a.title)}</strong><span>→</span></a>`).join('')}</div></div><aside class="glass-panel trending-panel"><div class="panel-title"><h2><span class="panel-icon">✣</span> Trending Topics</h2></div><div class="trend-list">${trending.map((t,i)=>`<a href="${tagUrl(t)}"><span class="trend-icon">${['⌘','△','▣','♡','⬡'][i]||'•'}</span><strong>${esc(t)}</strong><span>→</span></a>`).join('')}</div></aside></section>
<section class="feature-grid shell">${homeFeature('Insights',insight,'insights')}${homeFeature('Explainers',explainer,'explainers')}${homeFeature('Featured',popular,'featured')}</section>
</main>${footer()}`;}
function homeFeature(label,a,visual){return `<article class="feature-card glass-panel"><div class="feature-head"><h2><span class="panel-icon">${label==='Insights'?'→':label==='Explainers'?'⌂':'★'}</span> ${label}</h2><a href="/${label==='Featured'?'news':label.toLowerCase()}/">View all →</a></div><a href="${articleUrl(a)}" class="feature-link"><picture>
  <img class="feature-light-art" src="/assets/visuals/${visual}-light.webp" alt="">
  <img class="feature-dark-art" src="/assets/visuals/${visual}-dark.webp" alt="">
</picture><h3>${esc(a.title)}</h3><p>${esc(a.meta_description||'Context and analysis from Power & Chill.')}</p><time>${fmtShort(a.date).toUpperCase()}</time></a></article>`;}
function renderArticle(a,articles){const related=articles.filter(x=>x.slug!==a.slug&&(x.category===a.category||x.type===a.type)).slice(0,4);const keys=[a.key_point_1,a.key_point_2,a.key_point_3].filter(Boolean);const schema=JSON.stringify({'@context':'https://schema.org','@type':a.type==='News'?'NewsArticle':'Article',headline:a.title,description:a.meta_description||'',datePublished:a.date,mainEntityOfPage:{'@type':'WebPage','@id':DOMAIN+articleUrl(a)},author:{'@type':'Person',name:a.author||'Fara Sidhik'},publisher:{'@type':'NewsMediaOrganization',name:'Power & Chill',url:DOMAIN+'/'}});return `${head((a.seo_title||a.title)+' | Power & Chill',a.meta_description||'',DOMAIN+articleUrl(a),'article',schema)}${header()}<main class="shell article-page"><a class="back-link" href="/" data-back data-fallback="/">← Back</a><div class="article-layout"><article class="article-content"><div class="eyebrow">${esc(a.type)} · ${esc(a.category||'Data Centers')}</div><h1>${esc(a.title)}</h1>${a.meta_description?`<p class="article-dek">${esc(a.meta_description)}</p>`:''}<div class="author-line">${a.author_image?`<img src="${a.author_image}" alt="${esc(a.author||'Author')}">`:''}<div><strong>${esc(a.author||'Fara Sidhik')}</strong><span>${fmtLong(a.date)} · ${Math.max(1,Math.round((a.body||'').split(/\s+/).length/210))} min read</span></div></div>${keys.length?`<section class="keypoints"><h2>Key Points</h2><ul>${keys.map(k=>`<li>${esc(k)}</li>`).join('')}</ul></section>`:''}<div class="prose">${a.html}</div>${tagsHtml(a.tags)}<section class="end-cta"><div><strong>Get Power & Chill in your inbox</strong><span>Data center power and cooling news, weekly.</span></div><button class="subscribe-btn" data-subscribe>Subscribe</button></section></article><aside class="article-side"><div class="side-card side-news"><strong>Power & Chill newsletter</strong><p>Power and cooling intelligence for data center teams.</p><button class="subscribe-btn" data-subscribe>Subscribe</button></div><div class="side-card"><h2>Related Stories</h2>${related.map(x=>`<a href="${articleUrl(x)}"><span>${esc(x.type)}</span><strong>${esc(x.title)}</strong></a>`).join('')}</div></aside></div></main>${footer()}`;}

function renderListing(title,description,articles,urlPath){const categoryThumbs = {
  'Cooling': '/assets/visuals/category-cooling.webp',
  'Power': '/assets/visuals/category-power.webp',
  'Grid & Energy': '/assets/visuals/category-grid.webp',
  'Projects & Deals': '/assets/visuals/category-projects.webp'
};return `${head(`${title} | Power & Chill`,description,DOMAIN+urlPath)}${header()}<main class="shell archive-page"><a class="back-link" href="/" data-back data-fallback="/">← Back</a><div class="archive-head"><div class="eyebrow">POWER & CHILL</div><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="archive-grid">${articles.length?articles.map((a,i)=>`<a class="archive-card" href="${articleUrl(a)}"><img src="${categoryThumbs[a.category] || '/assets/visuals/category-default.webp'}" alt=""><div class="meta">${esc(a.category||a.type)} · ${fmtShort(a.date)}</div><h2>${esc(a.title)}</h2><p>${esc(a.meta_description||'')}</p><span>Read story →</span></a>`).join(''):'<p>No articles here yet.</p>'}</div></main>${footer()}`;}
function renderSearch(){return `${head('Search | Power & Chill','Search Power & Chill articles, companies and topics.',DOMAIN+'/search/')}${header()}<main class="shell search-page"><a class="back-link" href="/" data-back data-fallback="/">← Back</a><h1>Search Power & Chill</h1><form class="home-search search-large"><span>⌕</span><input id="searchInput" placeholder="Search cooling, power, companies, projects..."></form><div id="searchResults" class="search-results"></div></main><script>const input=document.getElementById('searchInput'),results=document.getElementById('searchResults');const initial=new URLSearchParams(location.search).get('q')||'';input.value=initial;let data=[];fetch('/search.json').then(r=>r.json()).then(x=>{data=x;run()});function run(){const q=input.value.trim().toLowerCase();if(!q){results.innerHTML='<p class="search-hint">Type a word or phrase to search the archive.</p>';return}const found=data.filter(a=>(a.title+' '+a.description+' '+a.category+' '+a.tags.join(' ')+' '+a.body).toLowerCase().includes(q));results.innerHTML=found.length?found.map(a=>'<a class="search-result" href="'+a.url+'"><span>'+a.type+' · '+a.date_display+'</span><h2>'+a.title+'</h2><p>'+a.description+'</p></a>').join(''):'<p>No matching articles found.</p>'}input.addEventListener('input',run);document.querySelector('.search-large').addEventListener('submit',e=>e.preventDefault());</script>${footer()}`;}

const utility = {
about:{title:'About Power & Chill',desc:'Independent coverage of data center power and cooling.',body:`<p>Power & Chill is an independent publication covering the power and cooling systems that keep data centers running: liquid cooling, UPS and backup power, switchgear, grid connections and the projects and deals behind them.</p><p>We write for engineers, facility managers, consultants, procurement teams and suppliers who need to know what changed, why it matters and what to watch next.</p><h2>How we work</h2><p>Our reporting starts with primary documents and official announcements where available, then adds independent reporting and context. Claims are attributed, uncertainty is made clear, and corrections are made when warranted.</p>`},
contact:{title:'Contact',desc:'Contact Power & Chill for editorial enquiries, corrections and general questions.',body:`<p>For editorial enquiries, corrections, feedback or general questions, contact <a href="mailto:editor@powerandchill.example">editor@powerandchill.example</a>.</p><h2>Corrections</h2><p>If you believe an Power & Chill article contains a factual error, please include the article link and the specific information you believe should be reviewed. We will assess the underlying sources and update the article where appropriate.</p>`},
privacy:{title:'Privacy Policy',desc:'How Power & Chill handles visitor information and newsletter interest.',body:`<p><strong>Last updated: September 18, 2026.</strong></p><p>Power & Chill is an independent publishing project. We aim to collect as little personal information as reasonably necessary to operate the site.</p><h2>Information you provide</h2><p>If you contact us by email, we receive the information you choose to include. If you ask to join the future newsletter launch list, your email address is used only to contact you about that launch unless you later choose to subscribe to another service.</p><h2>Website data</h2><p>Our hosting provider and any analytics services enabled on the site may process basic technical information such as IP address, browser or device information, requested pages and timestamps for security, reliability and aggregate site measurement. Power & Chill does not sell personal information.</p><h2>Third-party links</h2><p>Articles may link to third-party websites. Their privacy practices are governed by their own policies.</p><h2>Your choices</h2><p>You may ask us to remove an email address you previously provided by contacting <a href="mailto:editor@powerandchill.example">editor@powerandchill.example</a>.</p><h2>Changes</h2><p>This policy may be updated as Power & Chill adds new features or services. Material changes will be reflected on this page.</p>`},
terms:{title:'Terms of Use',desc:'Terms governing use of the Power & Chill website and editorial content.',body:`<p><strong>Last updated: September 18, 2026.</strong></p><p>By using Power & Chill, you agree to use the site lawfully and responsibly.</p><h2>Editorial information</h2><p>Power & Chill publishes news, analysis and explanatory material for general informational purposes. We work to keep information accurate and current, but rapidly developing events can change after publication. Nothing on the site is professional legal, financial, medical or investment advice.</p><h2>Copyright</h2><p>Unless otherwise stated, original Power & Chill text, branding and site materials are protected by applicable copyright law. You may link to our pages and quote limited portions with clear attribution. Republishing substantial portions or complete articles requires permission.</p><h2>Sources and third-party material</h2><p>Our reporting may reference or link to third-party sources. Those sources remain responsible for their own content, and a link does not imply endorsement.</p><h2>Availability</h2><p>We may update, correct, reorganize or remove site content and features as the publication develops. We do not guarantee uninterrupted availability.</p><h2>Contact</h2><p>Questions about these terms can be sent to <a href="mailto:editor@powerandchill.example">editor@powerandchill.example</a>.</p>`},
'editorial-standards':{title:'Editorial Standards & Corrections',desc:'The sourcing, attribution and corrections standards used by Power & Chill.',body:`<p>Power & Chill aims to make consequential AI developments understandable without sacrificing accuracy or context.</p><h2>Sourcing</h2><p>We prefer primary sources such as company announcements, regulatory documents, filings, research papers and official statements. Independent reporting and research are used to verify claims, establish context and identify what has materially changed.</p><h2>Attribution and uncertainty</h2><p>Claims, estimates and contested interpretations are attributed to their sources. When important facts remain uncertain or developing, we say so rather than presenting them as settled.</p><h2>AI-assisted workflows</h2><p>AI tools may assist with research organization, drafting workflows, editing or production. Editorial responsibility remains human. Sources are reviewed and the final article is checked before publication.</p><h2>Corrections</h2><p>When a material factual error is confirmed, we correct the article. Readers can report possible errors to <a href="mailto:editor@powerandchill.example">editor@powerandchill.example</a> with the article link and relevant details.</p>`}
};
function renderUtility(key){const p=utility[key];return `${head(`${p.title} | Power & Chill`,p.desc,`${DOMAIN}/${key}`)}${header()}<main class="shell utility-page"><a class="back-link" href="/" data-back data-fallback="/">← Back</a><div class="utility-content"><div class="eyebrow">POWER & CHILL</div><h1>${p.title}</h1>${p.body}</div></main>${footer()}`;}
function render404(){return `${head('Page Not Found | Power & Chill','The requested page could not be found.',DOMAIN+'/404')}${header()}<main class="shell not-found"><div class="eyebrow">404</div><h1>That page isn't here.</h1><p>The link may have changed or the page may no longer exist.</p><a class="primary-btn" href="/">Go to homepage →</a></main>${footer()}`;}

function writeDir(rel,html){const dir=path.join(OUT,rel);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'index.html'),html);}
function build(){fs.rmSync(OUT,{recursive:true,force:true});fs.mkdirSync(OUT,{recursive:true});const articles=readArticles().filter(a=>!isDraft(a));fs.cpSync(path.join(ROOT,'assets'),path.join(OUT,'assets'),{recursive:true});fs.copyFileSync(path.join(ROOT,'styles.css'),path.join(OUT,'styles.css'));fs.cpSync(path.join(ROOT,'importer'),path.join(OUT,'importer'),{recursive:true});fs.writeFileSync(path.join(OUT,'index.html'),renderHome(articles));for(const key of Object.keys(utility))writeDir(key,renderUtility(key));fs.writeFileSync(path.join(OUT,'404.html'),render404());writeDir('search',renderSearch());fs.mkdirSync(path.join(OUT,'articles'),{recursive:true});const redirects=[];for(const a of articles){writeDir(path.join('articles',a.slug),renderArticle(a,articles));if(a.fileSlug!==a.slug)redirects.push(`/articles/${a.fileSlug} /articles/${a.slug} 301`);}const groups=[['news','News','Latest data center power and cooling news and consequential industry developments.',a=>a.type==='News'],['insights','Insights','Analysis and context on data center power, cooling and energy.',a=>a.type==='Insight'],['explainers','Explainers','Clear explanations of the power and cooling technologies behind data centers.',a=>a.type==='Explainer']];for(const [dir,title,desc,filter] of groups)writeDir(dir,renderListing(title,desc,articles.filter(filter),`/${dir}/`));const categories=['Cooling','Power','Grid & Energy','Projects & Deals'];for(const c of categories)writeDir(path.join('category',slugify(c)),renderListing(c,`Latest Power & Chill coverage in ${c}.`,articles.filter(a=>articleCategories(a).includes(c)),categoryUrl(c)));const tagMap=new Map();for(const a of articles)for(const t of cleanTags(a.tags)){if(!tagMap.has(t))tagMap.set(t,[]);if(!tagMap.get(t).some(x=>x.slug===a.slug))tagMap.get(t).push(a)}for(const [t,arr] of tagMap)writeDir(path.join('tags',slugify(t)),renderListing(t,`Latest Power & Chill articles tagged ${t}.`,arr,tagUrl(t)));
const search=articles.map(a=>({title:a.title||'',description:a.meta_description||'',type:a.type||'',category:a.category||'',tags:cleanTags(a.tags),body:a.body||'',date_display:a.date?fmtShort(a.date):'',url:articleUrl(a)}));fs.writeFileSync(path.join(OUT,'search.json'),JSON.stringify(search,null,2));
const urls=[{loc:DOMAIN+'/'},...Object.keys(utility).map(k=>({loc:`${DOMAIN}/${k}`})),...groups.map(g=>({loc:`${DOMAIN}/${g[0]}/`})),...categories.map(c=>({loc:DOMAIN+categoryUrl(c)})),...articles.map(a=>({loc:DOMAIN+articleUrl(a),lastmod:a.date})),...Array.from(tagMap.keys()).map(t=>({loc:DOMAIN+tagUrl(t)}))];const unique=[...new Map(urls.map(x=>[x.loc,x])).values()];fs.writeFileSync(path.join(OUT,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${unique.map(x=>`  <url><loc>${x.loc}</loc>${x.lastmod?`<lastmod>${x.lastmod}</lastmod>`:''}</url>`).join('\n')}\n</urlset>`);fs.writeFileSync(path.join(OUT,'robots.txt'),`User-agent: *\nAllow: /\nSitemap: ${DOMAIN}/sitemap.xml\n`);if(redirects.length)fs.writeFileSync(path.join(OUT,'_redirects'),redirects.join('\n')+'\n');const verify=path.join(ROOT,'google3634daa9c093b941.html');if(fs.existsSync(verify))fs.copyFileSync(verify,path.join(OUT,'google3634daa9c093b941.html'));console.log(`Built ${articles.length} articles into dist/`);}
build();
