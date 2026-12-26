"use strict";
(() => {
  if(globalThis.socialSentryAcrossSiteFilterLoaded)return;
  globalThis.socialSentryAcrossSiteFilterLoaded=true;
  const rules=globalThis.SocialSentryContentRules;
  if(!rules)return;
  const KEY="contentSafetySettings", PAGE_ATTR="data-socialsentry-page-filtered", POST_ATTR="data-socialsentry-post-filtered";
  const demo=location.protocol==="chrome-extension:"&&location.pathname==="/safety-preview.html";
  if(!demo&&!/^https?:$/.test(location.protocol))return;
  const CARD_SELECTOR='article,[role="article"],[data-testid="tweet"],[data-testid="post-container"],[data-testid="feed-post"],shreddit-post,ytd-rich-item-renderer,ytd-video-renderer,ytd-grid-video-renderer,ytd-compact-video-renderer,figure';
  const PRIVATE_SELECTOR='input,textarea,select,form,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="dialog"],[role="log"],[aria-label*="private message" i],[aria-label*="direct message" i]';
  const IGNORE_TEXT=PRIVATE_SELECTOR+',script,style,noscript,template,button,[hidden],[aria-hidden="true"]';
  let enabled=false,observer=null,timer=null,overlay=null,overlayText=null,banner=null,bannerText=null,pageBlocked=false,loading=true;
  let hidden=new Set();
  const getSettings=s=>s?.enabled===true&&s?.scanPages!==false;
  function privateRoute(){
    if(demo)return false;
    // Avoid scanning recognizable private chat, inbox and mail routes.
    return /(?:^|\/)(?:messages?|inbox|direct|chat|chats|mail)(?:\/|$)/i.test(location.pathname)||
      /^(?:mail\.|web\.whatsapp\.|messenger\.|chat\.)/i.test(location.hostname);
  }
  function cssSet(element,value){element.style.cssText=value;}
  const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
  function pauseWithin(root){
    if(!root?.querySelectorAll)return;
    for(const media of root.querySelectorAll("video,audio")){
      try{if(!media.paused)media.pause();}catch{}
    }
  }
  function removeOverlay(){
    document.documentElement?.removeAttribute(PAGE_ATTR);
    pageBlocked=false;
    overlay?.remove();overlay=null;overlayText=null;
  }
  function hideEntirePage(reason){
    const root=document.documentElement;
    if(!root)return;
    pageBlocked=true;root.setAttribute(PAGE_ATTR,"");
    pauseWithin(document);
    removeBanner();
    if(overlay&&overlay.isConnected){overlayText.textContent=reason;return;}
    overlay=el("div");
    cssSet(overlay,"all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;display:grid!important;place-items:center!important;background:#080f1e!important;visibility:visible!important;");
    const shadow=overlay.attachShadow({mode:"closed"});
    const style=el("style",`
      :host{all:initial}*{box-sizing:border-box}main{font:15px/1.6 "Segoe UI",Arial,sans-serif;color:#f8fafc;background:#111c30;border:1px solid #2b3b52;border-radius:20px;padding:32px;width:min(90vw,510px);text-align:center}
      .logo{display:grid;place-items:center;width:57px;height:57px;margin:0 auto 16px;background:#2563eb;border-radius:15px;font-weight:800;font-size:22px}h1{font-size:26px;margin:5px 0}p{margin:12px 0;color:#bdccdc}small{color:#a0aec4;display:block}button{margin-top:15px;background:#2563eb;color:white;border:0;border-radius:9px;padding:12px 18px;font:650 14px "Segoe UI",sans-serif;cursor:pointer}button:focus-visible{outline:2px solid #67e8f9}`);
    const main=el("main");main.setAttribute("role","alert");
    const logo=el("div","SS");logo.className="logo";
    overlayText=el("p",reason);
    const leave=el("button","Return to my studies");
    leave.addEventListener("click",()=>location.replace("https://www.google.com/"));
    main.append(logo,el("h1","Content hidden by SocialSentry"),overlayText,el("small","A local indicator triggered the safety filter. This is not a definitive classification."),leave);
    shadow.append(style,main);root.append(overlay);
  }
  function removeBanner(){banner?.remove();banner=null;bannerText=null;}
  function updateBanner(){
    if(demo){
      const status=document.getElementById("previewStatus");
      const value=enabled?(hidden.size?"Filter active — "+hidden.size+" mock post hidden":"Filter active — no matching mock posts"):"Filter off — enable Content Safety and across-site filtering";
      if(status&&status.textContent!==value)status.textContent=value;
    }
    if(pageBlocked||!hidden.size){removeBanner();return;}
    if(!(banner&&banner.isConnected)){
      banner=el("div");
      cssSet(banner,"all:initial!important;position:fixed!important;bottom:16px!important;right:16px!important;max-width:calc(100vw - 32px)!important;z-index:2147483646!important;");
      const shadow=banner.attachShadow({mode:"closed"});
      shadow.append(el("style","div{font:600 12px/1.4 'Segoe UI',Arial,sans-serif;border:1px solid #395572;padding:11px 14px;border-radius:11px;background:#10233a;color:#e2efff;box-shadow:0 6px 22px #0005}"));
      bannerText=el("div");bannerText.setAttribute("role","status");shadow.append(bannerText);document.documentElement?.append(banner);
    }
    bannerText.textContent="SocialSentry · "+hidden.size+" age-labeled item"+(hidden.size===1?"":"s")+" hidden";
  }
  function unhide(node){node.removeAttribute(POST_ATTR);hidden.delete(node);}
  function clearCards(){for(const node of hidden)node.removeAttribute(POST_ATTR);hidden.clear();removeBanner();}
  function reset(){removeOverlay();clearCards();if(demo)updateBanner();}
  function allowed(node){return !!node&&!node.closest(PRIVATE_SELECTOR);}
  // Read only bounded ordinary text nodes and media labels, not form values.
  function ordinaryText(root,limit){
    if(!allowed(root))return "";
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let result="",visited=0;
    while(visited++<180&&result.length<limit&&walker.nextNode()){
      const n=walker.currentNode;
      if(n.parentElement&&!n.parentElement.closest(IGNORE_TEXT))result+=" "+n.nodeValue.slice(0,limit-result.length);
    }
    return result.slice(0,limit);
  }
  function labelsFor(card){
    const labels=[];
    for(const node of [...card.querySelectorAll("img[alt],video[title],video[aria-label],a[aria-label],figcaption")].slice(0,25)){
      if(!allowed(node))continue;
      labels.push((node.getAttribute("alt")||node.getAttribute("title")||node.getAttribute("aria-label")||ordinaryText(node,150)).slice(0,150));
    }
    return labels.join(" ").slice(0,1300);
  }
  function pageInfo(){
    if(demo)return {};
    const descriptions=[...document.querySelectorAll('meta[name="description" i],meta[property="og:description" i],meta[property="og:title" i]')].slice(0,8).map(m=>m.content||"");
    const ratings=[...document.querySelectorAll('meta[name="rating" i],meta[property="rating" i],meta[name="content-rating" i],meta[name="RATING" i]')].slice(0,8).map(m=>m.content||"");
    // Some sites declare their rating using the recognized adult-content RTA metadata value.
    const headings=[...document.querySelectorAll("h1,h2")].filter(h=>allowed(h)&&!h.closest(CARD_SELECTOR)).slice(0,6).map(h=>ordinaryText(h,220));
    return {hostname:location.hostname,title:document.title.slice(0,400),description:descriptions.join(" ").slice(0,1000),heading:headings.join(" ").slice(0,1000),rating:ratings};
  }
  function mark(node){
    node.setAttribute(POST_ATTR,"");hidden.add(node);pauseWithin(node);
  }
  function inspectCard(card){
    if(!allowed(card)){if(hidden.has(card))unhide(card);return;}
    const outcome=rules.classifyPost(ordinaryText(card,2700),labelsFor(card));
    if(outcome.matched)mark(card);else if(hidden.has(card))unhide(card);
  }
  function scan(){
    if(!enabled||!document.documentElement)return;
    if(privateRoute()){reset();return;}
    const page=rules.classifyPage(pageInfo());
    if(page.matched){hideEntirePage(page.reason);return;}
    if(pageBlocked)removeOverlay();
    // Recheck previously hidden cards in case the feed reuses or removes DOM elements.
    for(const card of [...hidden]){
      if(!card.isConnected){hidden.delete(card);continue;}
      inspectCard(card);
    }
    // Only inspect bounded, nearby post cards; no continuous whole-page text scanning.
    let found=0;
    for(const card of document.querySelectorAll(CARD_SELECTOR)){
      if(found>=120)break;
      if(hidden.has(card)||!allowed(card)||card.closest("["+POST_ATTR+"]"))continue;
      const rect=card.getBoundingClientRect();
      if(!demo&&(rect.bottom< -550||rect.top>window.innerHeight+550||rect.width===0||rect.height===0))continue;
      found++;
      // When a large media container already has a recognized outer post, use the outer post.
      const parentCard=card.parentElement?.closest(CARD_SELECTOR);
      if(parentCard&&parentCard.contains(card))continue;
      inspectCard(card);
    }
    updateBanner();
  }
  function schedule(wait=180){
    if(!enabled||timer!==null)return;
    timer=setTimeout(()=>{timer=null;try{scan();}catch(e){console.warn("SocialSentry content filter:",e.message);}},wait);
  }
  function start(){
    if(observer)return;
    observer=new MutationObserver(()=>schedule());
    observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["content","alt","title","aria-label","name","property"]});
    window.addEventListener("scroll",onScroll,{passive:true});
    window.addEventListener("popstate",onScroll);
    document.addEventListener("play",onPlay,true);
    schedule(0);
  }
  function onScroll(){schedule(100);}
  function onPlay(e){
    if(enabled&&e.target&&(pageBlocked||e.target.closest?.("["+POST_ATTR+"]"))){try{e.target.pause?.();}catch{}}
  }
  function stop(){
    observer?.disconnect();observer=null;clearTimeout(timer);timer=null;
    window.removeEventListener("scroll",onScroll);
    window.removeEventListener("popstate",onScroll);
    document.removeEventListener("play",onPlay,true);reset();
  }
  function setSettings(s){
    enabled=getSettings(s);loading=false;
    if(enabled)start();else stop();
    if(demo&&!enabled)updateBanner();
  }
  chrome.storage.onChanged.addListener((c,area)=>{if(area==="local"&&c[KEY])setSettings(c[KEY].newValue);});
  // Wait for settings asynchronously; page rendering may have begun before a match is detected.
  chrome.storage.local.get(KEY).then(r=>{if(loading)setSettings(r[KEY]);}).catch(()=>{if(loading)setSettings(null);});
  document.addEventListener("DOMContentLoaded",()=>{if(enabled)schedule(0);else if(demo&&!loading)updateBanner();},{once:true});
})();
