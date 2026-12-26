"use strict";
(() => {
  if (globalThis.socialSentryContentLoaded) return;
  globalThis.socialSentryContentLoaded = true;
  const defaults = {enabled:true,detectInsecureHTTP:true,detectSuspiciousURLs:true,detectInsecureForms:true};
  let settings={...defaults}, observer=null, timer=null, host=null, card=null, hideTimer=null;
  let reported=false, reporting=false, displayed=new Set(), currentLevel="";
  function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  function hide(){clearTimeout(hideTimer);host?.remove();host=null;card=null;currentLevel="";}
  function show(warning){
    if(!settings.enabled||!warning||displayed.has(warning.type))return;
    if(currentLevel==="high"&&warning.level!=="high")return;
    displayed.add(warning.type);hide();currentLevel=warning.level;
    host=element("div");host.style.cssText="all:initial!important;position:fixed!important;top:18px!important;right:18px!important;z-index:2147483647!important;width:360px!important;max-width:calc(100vw - 36px)!important;";
    const shadow=host.attachShadow({mode:"closed"});
    const css=element("style");css.textContent=`
      *{box-sizing:border-box}.card{font:13px/1.55 "Segoe UI",Arial,sans-serif;color:#f8fafc;background:#111c30;border:1px solid #334155;border-left:4px solid #fbbf24;border-radius:13px;padding:17px;box-shadow:0 12px 32px #0006}.high{border-left-color:#f87171}.low{border-left-color:#60a5fa}.head,.actions{display:flex;align-items:center;gap:10px}.logo{display:grid;place-items:center;background:#2563eb;width:34px;height:34px;border-radius:9px;font-weight:bold}.brand{flex:1;font-weight:700}.label{margin-top:12px;color:#fbbf24;font-size:11px;font-weight:700}.high .label{color:#f87171}.low .label{color:#60a5fa}h2{font-size:17px;margin:8px 0}p{margin:6px 0;color:#cbd5e1;overflow-wrap:anywhere}.domain,small{color:#94a3b8;font-size:11px}.actions{margin-top:13px}button{cursor:pointer;border:1px solid #334155;background:#18263c;color:white;padding:9px;border-radius:8px;font:600 12px "Segoe UI",sans-serif;flex:1}button:first-child{background:#2563eb}button:focus-visible{outline:2px solid #60a5fa}small{display:block;margin-top:10px}
    `;
    card=element("div","card "+(warning.level||"medium"));card.setAttribute("role","alert");
    const head=element("div","head");head.append(element("div","logo","SS"),element("div","brand","SocialSentry · Privacy Guardian"));
    const label=element("div","label",warning.level==="high"?"HIGH RISK INDICATOR":warning.level==="low"?"SECURITY NOTICE":"SECURITY CAUTION");
    const title=element("h2","",warning.title||"Potential security risk");
    const desc=element("p","",warning.description||"Verify this site before sharing information.");
    const domain=element("p","domain","Website: "+location.hostname);
    const actions=element("div","actions");const leave=element("button","","Leave website"),dismiss=element("button","","Dismiss");
    leave.addEventListener("click",()=>location.replace("https://www.google.com/"));dismiss.addEventListener("click",hide);actions.append(leave,dismiss);
    card.append(head,label,title,desc,domain,actions,element("small","","Local analysis · No form input values collected"));
    shadow.append(css,card);document.documentElement.append(host);
    if(warning.level!=="high")hideTimer=setTimeout(hide,15000);
  }
  async function send(message){try{return await chrome.runtime.sendMessage(message);}catch(e){return null;}}
  function inspectHTTP(){if(settings.enabled&&settings.detectInsecureHTTP&&location.protocol==="http:")show({type:"insecure-http",title:"Unencrypted website",description:"This site uses HTTP. Avoid entering passwords or sensitive details.",level:"medium"});}
  function sensitive(field){
    // Inspect attributes, never the user-entered value.
    const type=(field.getAttribute("type")||"").toLowerCase();
    const ac=(field.getAttribute("autocomplete")||"").toLowerCase().split(/\s+/);
    if(type==="password"||ac.some(t=>["current-password","new-password","one-time-code","cc-number","cc-csc","cc-exp","cc-exp-month","cc-exp-year"].includes(t)))return true;
    return /password|passwd|passcode|credit.?card|card.?number|cvv|cvc|aadhaar|aadhar|social.?security|one.?time.?password|(?:^|[\s_-])otp(?:$|[\s_-])/i.test((field.getAttribute("name")||"")+" "+(field.id||""));
  }
  function insecure(field){
    if(location.protocol==="http:")return true;
    if(!field.form)return false;
    try{
      const form=field.form;
      if(new URL(form.getAttribute("action")||location.href,document.baseURI).protocol==="http:")return true;
      return [...form.querySelectorAll("[formaction]")].some(el=>new URL(el.getAttribute("formaction"),document.baseURI).protocol==="http:");
    }catch{return false;}
  }
  async function report(){
    if(!settings.enabled||!settings.detectInsecureForms||reported||reporting)return;
    reporting=true;
    show({type:"insecure-sensitive-form",title:"Sensitive information at risk",description:"A sensitive field may send information using an insecure connection. Verify the site before entering confidential information.",level:"high"});
    try{const response=await send({type:"REPORT_INSECURE_FORM"});reported=response?.success===true;}finally{reporting=false;}
  }
  function scan(){
    if(!settings.enabled||!settings.detectInsecureForms||reported||reporting)return;
    for(const field of document.querySelectorAll("input"))if(sensitive(field)&&insecure(field)){report();break;}
  }
  function observe(){if(observer||!settings.enabled||!settings.detectInsecureForms)return;observer=new MutationObserver(()=>{if(timer===null)timer=setTimeout(()=>{timer=null;scan();},600);});observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["type","name","id","autocomplete","action","formaction"]});}
  function stop(){observer?.disconnect();observer=null;clearTimeout(timer);timer=null;}
  async function urlAnalysis(){if(!settings.enabled||!settings.detectSuspiciousURLs)return;const r=await send({type:"PRIVACY_PAGE_READY"});if(r?.success&&r.warning&&settings.enabled&&settings.detectSuspiciousURLs)show(r.warning);}
  document.addEventListener("focusin",e=>{if(e.target instanceof HTMLInputElement&&sensitive(e.target)&&insecure(e.target))report();});
  chrome.runtime.onMessage.addListener((m,sender)=>{if(sender.id===chrome.runtime.id&&m?.type==="PRIVACY_WARNING"&&settings.enabled&&settings.detectSuspiciousURLs)show({type:m.warningType||"suspicious-url",title:m.title,description:m.description,level:m.level});});
  chrome.storage.onChanged.addListener((c,area)=>{if(area!=="local"||!c.privacySettings)return;const prior=settings;settings={...defaults,...c.privacySettings.newValue};hide();displayed.clear();if(!settings.enabled){stop();return;}if(!settings.detectInsecureForms)stop();else{if(!prior.enabled||!prior.detectInsecureForms)reported=false;observe();scan();}inspectHTTP();if(!prior.enabled||!prior.detectSuspiciousURLs)urlAnalysis();});
  (async()=>{try{const r=await chrome.storage.local.get("privacySettings");settings={...defaults,...r.privacySettings};if(!settings.enabled)return;inspectHTTP();observe();scan();await urlAnalysis();}catch(e){console.warn("SocialSentry could not initialize protection",e);}})();
})();
