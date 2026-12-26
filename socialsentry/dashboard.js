"use strict";
const $=id=>document.getElementById(id);
const text=(id,value)=>{$(id).textContent=String(value);};
const el=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=String(value);return e;};
const numeric=v=>Math.max(0,Math.floor(Number(v)||0));
const num=v=>numeric(v).toLocaleString("en-IN");
const time=v=>{v=numeric(v);const h=Math.floor(v/3600),m=Math.floor(v%3600/60),s=v%60;return h?h+"h "+m+"m":m?m+"m "+s+"s":s+"s";};
const total=data=>Object.values(data||{}).reduce((a,b)=>a+numeric(b),0);
const socialSites=["instagram.com","facebook.com","youtube.com","youtu.be","youtube-nocookie.com","googlevideo.com","snapchat.com","twitter.com","x.com","reddit.com","whatsapp.com","linkedin.com","telegram.org","tiktok.com","discord.com","threads.net"];
const defaultPrivacy={enabled:true,detectInsecureHTTP:true,detectSuspiciousURLs:true,detectInsecureForms:true};
const privacyMap={dashboardPrivacyToggle:"enabled",dashboardHttpToggle:"detectInsecureHTTP",dashboardUrlToggle:"detectSuspiciousURLs",dashboardFormToggle:"detectInsecureForms"};
let focus=false,sites=[],privacy={...defaultPrivacy},alerts=[],ready=false,busy=false,refreshing=false,pending=false,managerSignature="";
async function send(message){const r=await chrome.runtime.sendMessage(message);if(!r?.success)throw new Error(r?.error||"Background did not reply");return r;}
function localDate(date=new Date()){return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");}
function empty(container,caption){container.replaceChildren(el("div","empty-state",caption));}
function note(id,message,error=false){$(id).hidden=!message;$(id).className="message"+(error?" error":"");text(id,message);}
function setConnection(ok,message){ready=ok;text("connectionStatus",message);$("connectionStatus").className="tag "+(ok?"ok":"error");}
function setControls(){
  for(const id of ["focusBtn","addWebsiteBtn","websiteInput","restoreDefaultsBtn","clearPrivacyHistoryBtn"])$(id).disabled=busy||!ready;
  for(const input of $("blockedWebsiteList").querySelectorAll("button,input"))input.disabled=busy||!ready;
  for(const [id,key] of Object.entries(privacyMap)){$(id).checked=privacy[key]===true;$(id).disabled=busy||!ready||(key!=="enabled"&&!privacy.enabled);}
  $("focusBtn").textContent=focus?"Disable Focus Mode":"Enable Focus Mode";$("focusBtn").classList.toggle("active",focus);
}
function renderAnalytics(data){
  const today=data[localDate()]||{};
  text("currentDate",new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"}));
  text("totalTime",time(total(today)));
  text("socialTime",time(Object.entries(today).filter(([d])=>socialSites.some(s=>d===s||d.endsWith("."+s))).reduce((a,[,v])=>a+numeric(v),0)));
  text("websiteCount",num(Object.keys(today).length));
  const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return {date:d,n:total(data[localDate(d)])};});
  const max=Math.max(60,...days.map(x=>x.n)),chart=$("weeklyChart");chart.replaceChildren();
  for(const day of days){const col=el("div","chart-column"),track=el("div","bar-container"),bar=el("div","chart-bar");bar.style.height=(day.n/max*100)+"%";bar.title=localDate(day.date)+": "+time(day.n);track.append(bar);col.append(el("span","chart-value",time(day.n)),track,el("span","chart-day",day.date.toLocaleDateString("en-IN",{weekday:"short"})));chart.append(col);}
  const list=$("websiteList"),entries=Object.entries(today).sort((a,b)=>numeric(b[1])-numeric(a[1]));
  list.replaceChildren();if(!entries.length){empty(list,"No browsing activity recorded today.");return;}
  const top=Math.max(1,...entries.map(x=>numeric(x[1])));
  for(const [domain,seconds] of entries){const row=el("div","website-row"),info=el("div","website-info"),track=el("div","progress-track"),fill=el("div","progress-fill");fill.style.width=(numeric(seconds)/top*100)+"%";track.append(fill);info.append(el("strong","",domain),track);row.append(el("div","website-icon",domain.charAt(0).toUpperCase()),info,el("span","website-time",time(seconds)));list.append(row);}
}
function renderFocus(){
  const count=sites.filter(x=>x.enabled).length;text("focusModeStatus",focus?"Active":"Inactive");
  $("focusModeStatus").className=focus?"green":"";
  text("protectionMessage",focus?"Focus Mode is active. "+count+" domains selected for restriction.":"Focus Mode is disabled.");
  text("managedCount",num(sites.length));text("enabledCount",num(count));text("disabledCount",num(sites.length-count));
}
function renderManager(force=false){
  const signature=JSON.stringify(sites);if(!force&&signature===managerSignature)return;managerSignature=signature;
  const list=$("blockedWebsiteList");list.replaceChildren();if(!sites.length){empty(list,"No websites added. Add a website or restore defaults.");return;}
  for(const site of sites){
    const row=el("div","blocked-website-row"),info=el("div","website-info");
    info.append(el("strong","",site.domain),el("small",site.enabled?"green":"",site.enabled?"Restriction enabled":"Restriction disabled"));
    const label=el("label","switch"),cb=el("input");cb.type="checkbox";cb.checked=site.enabled;cb.disabled=busy||!ready;cb.setAttribute("aria-label","Restrict "+site.domain);label.append(cb,el("span"));
    cb.addEventListener("change",()=>{const enabled=cb.checked;editSites(list=>list.map(s=>s.domain===site.domain?{...s,enabled}:s),"Restriction updated.");});
    const remove=el("button","remove-btn","×");remove.type="button";remove.disabled=busy||!ready;remove.setAttribute("aria-label","Remove "+site.domain);
    remove.addEventListener("click",()=>{if(confirm("Remove "+site.domain+" from the block list?"))editSites(list=>list.filter(s=>s.domain!==site.domain),"Website removed.");});
    row.append(el("div","website-icon",site.domain.charAt(0).toUpperCase()),info,label,remove);list.append(row);
  }
}
async function transaction(fn,channel,success){
  if(busy||!ready)return false;busy=true;setControls();note(channel,"");let ok=false;
  try{await fn();note(channel,success);ok=true;}catch(e){note(channel,e.message||"Unable to update settings.",true);console.error(e);}
  finally{busy=false;managerSignature="";await refresh();}return ok;
}
async function editSites(change,success){
  return transaction(async()=>{
    const previous=await getWebsiteSettings();const next=change(previous.map(s=>({...s})));
    if(next.length>5000)throw new Error("Website limit reached.");
    await saveWebsiteSettings(next);
    try{await send({type:"REFRESH_FOCUS_RULES"});}
    catch(error){try{await saveWebsiteSettings(previous);await send({type:"REFRESH_FOCUS_RULES"});}catch{throw new Error("Could not synchronize restrictions. Reload the extension and review the block list.");}throw error;}
  },"managerMessage",success);
}
function renderPrivacy(result){
  privacy={...defaultPrivacy,...result.settings};
  const stats=result.statistics||{},p=privacy;
  alerts=Array.isArray(result.alerts)?result.alerts.filter(x=>x&&typeof x==="object").slice(0,100).sort((a,b)=>b.timestamp-a.timestamp):[];
  const enabled=p.enabled===true,active=enabled?Object.keys(defaultPrivacy).slice(1).filter(k=>p[k]).length:0;
  text("privacyStatusBadge",!enabled?"Disabled":active===3?"Protection active":active?"Partially active":"No modules active");
  $("privacyStatusBadge").className="tag "+(enabled&&active===3?"ok":enabled?"warning":"");
  text("privacyOverviewMessage",enabled?"Monitoring with "+active+" enabled protection modules.":"Privacy Guardian is disabled.");
  text("activePrivacyModules",active+"/3");
  for(const [id,k] of [["httpModuleStatus","detectInsecureHTTP"],["urlModuleStatus","detectSuspiciousURLs"],["formModuleStatus","detectInsecureForms"]]){text(id,enabled&&p[k]?"Active":"Disabled");$(id).className=enabled&&p[k]?"green":"";}
  for(const [id,k] of [["privacyTotalScans","totalScans"],["privacyLowRisk","lowRisk"],["privacyMediumRisk","mediumRisk"],["privacyHighRisk","highRisk"],["privacyInsecureForms","insecureForms"]])text(id,num(stats[k]));
  text("privacyAlertCount",num(alerts.length));text("alertHistoryCount",num(alerts.length)+" alerts");
  const low=numeric(stats.lowRisk),medium=numeric(stats.mediumRisk),high=numeric(stats.highRisk),sum=low+medium+high;
  const pct=v=>sum?v/sum*100:0;const donut=$("riskDonut");
  donut.style.setProperty("--low-end",pct(low)+"%");donut.style.setProperty("--medium-end",Math.min(100,pct(low+medium))+"%");donut.style.setProperty("--high-end",sum?"100%":"0%");
  donut.setAttribute("aria-label",sum?low+" low, "+medium+" medium and "+high+" high-risk URL scans":"No website scans recorded");text("riskChartTotal",num(sum));
  for(const [k,v] of [["low",low],["medium",medium],["high",high]]){text(k+"RiskPercentage",pct(v).toFixed(1)+"%");text(k+"RiskCount",num(v)+" scans");}
  renderAlerts();
}
function renderAlerts(){
  const query=$("securityAlertSearch").value.trim().toLowerCase(),level=$("securityRiskFilter").value,type=$("securityTypeFilter").value;
  const matches=alerts.filter(a=>{const risks=Array.isArray(a.risks)?a.risks:[];return(level==="all"||a.level===level)&&(type==="all"||risks.some(r=>r.type===type))&&(!query||[a.hostname,a.level,...risks.flatMap(r=>[r.title,r.description,r.type])].join(" ").toLowerCase().includes(query));});
  text("filteredAlertCount","Showing "+matches.length+" of "+alerts.length+" alerts");
  const list=$("securityAlertList");list.replaceChildren();if(!matches.length){empty(list,alerts.length?"No alerts match your filters.":"No security alerts recorded yet.");return;}
  for(const alert of matches){const level=["low","medium","high"].includes(alert.level)?alert.level:"low";const card=el("article","alert-card "+level),content=el("div","alert-content"),risks=Array.isArray(alert.risks)?alert.risks:[];
    content.append(el("h3","",risks[0]?.title||"Security indicator"),el("p","",alert.hostname||"Unknown website"));
    for(const risk of risks)content.append(el("p","",(risk.title||"Indicator")+": "+(risk.description||"")));
    const date=new Date(alert.timestamp);content.append(el("small","",Number.isNaN(date.getTime())?"Unknown time":date.toLocaleString("en-IN")));
    const badge=el("span","risk-badge "+({low:"green",medium:"yellow",high:"red"}[level]),level.toUpperCase()+" · "+Math.min(numeric(alert.score),100)+"/100");card.append(content,badge);list.append(card);
  }
}
async function refresh(){
  if(busy||refreshing){pending=true;return;}refreshing=true;
  try{
    const stored=await chrome.storage.local.get(["screenTimeData","focusEnabled","blockedWebsites"]);
    if(busy){pending=true;return;}
    focus=stored.focusEnabled===true;sites=Array.isArray(stored.blockedWebsites)?stored.blockedWebsites:[];
    renderAnalytics(stored.screenTimeData||{});renderFocus();renderManager();
    await send({type:"PING"});const p=await send({type:"GET_PRIVACY_DATA"});if(busy){pending=true;return;}
    renderPrivacy(p);setConnection(true,"Engine connected");
  }catch(e){setConnection(false,"Engine unavailable — reload extension");note("privacySettingsMessage",e.message,true);console.error(e);}
  finally{refreshing=false;setControls();if(pending&&!busy){pending=false;refresh();}}
}
$("focusBtn").addEventListener("click",()=>transaction(()=>send({type:"SET_FOCUS_MODE",enabled:!focus}),"managerMessage","Focus Mode updated."));
$("addWebsiteForm").addEventListener("submit",async e=>{e.preventDefault();const domain=normalizeDomain($("websiteInput").value);if(!domain){note("managerMessage","Enter a valid domain, such as discord.com.",true);return;}if(await editSites(list=>{if(list.some(s=>s.domain===domain))throw new Error("Website already exists.");return [...list,{domain,enabled:true}];},"Website added: "+domain))$("websiteInput").value="";});
$("restoreDefaultsBtn").addEventListener("click",()=>{if(confirm("Restore the original defaults? This replaces your custom list."))editSites(()=>getDefaultWebsites(),"Default websites restored.");});
for(const [id,key] of Object.entries(privacyMap))$(id).addEventListener("change",e=>{const enabled=e.target.checked;transaction(()=>send({type:"SET_PRIVACY_SETTINGS",settings:{[key]:enabled}}),"privacySettingsMessage","Protection settings updated.");});
$("clearPrivacyHistoryBtn").addEventListener("click",()=>{if(confirm("Clear security alerts and reset security statistics? Screen-time and Focus Mode data will be kept."))transaction(async()=>{await send({type:"CLEAR_PRIVACY_HISTORY"});$("securityAlertSearch").value="";$("securityRiskFilter").value="all";$("securityTypeFilter").value="all";},"privacySettingsMessage","Security history cleared.");});
$("securityAlertSearch").addEventListener("input",renderAlerts);$("securityRiskFilter").addEventListener("change",renderAlerts);$("securityTypeFilter").addEventListener("change",renderAlerts);$("refreshSecurityBtn").addEventListener("click",refresh);
function nav(){document.querySelectorAll(".nav-item").forEach(a=>a.classList.toggle("active",a.hash===(location.hash||"#overview")));}
window.addEventListener("hashchange",nav);nav();
chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&Object.keys(changes).some(k=>["screenTimeData","focusEnabled","blockedWebsites","privacySettings","privacyStatistics","privacyAlerts"].includes(k)))refresh();});
window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});setInterval(()=>{if(!document.hidden)refresh();},10000);
refresh();
