"use strict";
const $=id=>document.getElementById(id);
const settingsMap={privacyToggle:"enabled",httpDetectionToggle:"detectInsecureHTTP",urlDetectionToggle:"detectSuspiciousURLs",formDetectionToggle:"detectInsecureForms"};
let ready=false,busy=false,focus=false,settings={},generation=0;
const defaults={enabled:true,detectInsecureHTTP:true,detectSuspiciousURLs:true,detectInsecureForms:true};
async function send(message){
  const r=await chrome.runtime.sendMessage(message);
  if(!r?.success)throw new Error(r?.error||"Background did not reply");
  return r;
}
function connection(ok,message){ready=ok;$("connectionStatus").className="status "+(ok?"ok":"error");$("connectionStatus").textContent=message;}
function message(text){$("message").hidden=!text;$("message").textContent=text;}
function number(v){return Math.max(0,Number(v)||0).toLocaleString("en-IN");}
function renderControls(){
  $("focusBtn").disabled=busy||!ready;$("focusBtn").textContent=focus?"Disable Focus Mode":"Enable Focus Mode";$("focusBtn").classList.toggle("active",focus);$("focusBtn").setAttribute("aria-pressed",String(focus));
  for(const [id,key] of Object.entries(settingsMap)){$(id).checked=settings[key]===true;$(id).disabled=busy||!ready||(key!=="enabled"&&!settings.enabled);}
}
async function refresh(){
  if(busy)return;
  const seq=++generation;
  try{
    await send({type:"PING"});
    const [p,s]=await Promise.all([send({type:"GET_PRIVACY_DATA"}),chrome.storage.local.get(["focusEnabled","blockedWebsites"])]);
    if(seq!==generation||busy)return;
    settings={...defaults,...p.settings};focus=s.focusEnabled===true;
    const count=(s.blockedWebsites||[]).filter(x=>x.enabled).length;
    $("focusStatus").textContent=focus?"Focus Mode active · "+count+" selected domains":"Focus Mode disabled";
    const countModules=Object.keys(defaults).slice(1).filter(k=>settings[k]).length;
    $("privacyStatus").textContent=settings.enabled?"Enabled · "+countModules+"/3 modules":"Protection disabled";
    $("privacyTotalScans").textContent=number(p.statistics?.totalScans);
    $("privacyAlertCount").textContent=number(p.alerts?.length);
    $("privacyHighRisk").textContent=number(p.statistics?.highRisk);
    $("privacyInsecureForms").textContent=number(p.statistics?.insecureForms);
    connection(true,"Background engine connected");
  }catch(e){if(seq!==generation||busy)return;connection(false,"Engine unavailable — reload SocialSentry");message(e.message);console.error(e);}
  renderControls();
}
async function change(request){
  if(busy||!ready)return;
  busy=true;generation++;renderControls();message("");
  try{await send(request);}catch(e){message(e.message);console.error(e);}
  finally{busy=false;await refresh();}
}
$("focusBtn").addEventListener("click",()=>change({type:"SET_FOCUS_MODE",enabled:!focus}));
for(const [id,key] of Object.entries(settingsMap))$(id).addEventListener("change",e=>change({type:"SET_PRIVACY_SETTINGS",settings:{[key]:e.target.checked}}));
async function openDashboard(hash=""){try{await chrome.tabs.create({url:chrome.runtime.getURL("dashboard.html")+hash});window.close();}catch(e){message(e.message);}}
$("dashboardBtn").addEventListener("click",()=>openDashboard());
$("privacyDashboardBtn").addEventListener("click",()=>openDashboard("#privacyGuardian"));
chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&Object.keys(changes).some(k=>["focusEnabled","blockedWebsites","privacySettings","privacyStatistics","privacyAlerts"].includes(k)))refresh();});
refresh();setInterval(refresh,5000);


// Fact Checker is independent of the background engine.
async function openFactChecker(withSelection=false){
  let draftKey=null;
  try{
    if(withSelection){
      try{
        const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
        if(Number.isInteger(tab?.id)&&/^https?:\/\//i.test(tab.url||"")){
          const reply=await chrome.tabs.sendMessage(tab.id,{type:"SOCIALSENTRY_SELECTED_CLAIM"},{frameId:0});
          const claim=typeof reply?.text==="string"?reply.text.trim().slice(0,3000):"";
          if(claim&&chrome.storage.session){
            draftKey="factcheckDraft:"+crypto.randomUUID();
            await chrome.storage.session.set({[draftKey]:{claim,createdAt:Date.now()}});
          }
        }
      }catch(e){
        // Restricted sites, previously opened tabs or missing selection: use manual entry.
        if(draftKey){try{await chrome.storage.session.remove(draftKey);}catch{}draftKey=null;}
      }
    }
    const suffix=draftKey?"#"+draftKey.slice("factcheckDraft:".length):withSelection?"#manual":"";
    await chrome.tabs.create({url:chrome.runtime.getURL("factcheck.html")+suffix});
    window.close();
  }catch(e){
    if(draftKey){try{await chrome.storage.session.remove(draftKey);}catch{}}
    message("Could not open Fact Checker: "+e.message);
  }
}
$("openFactCheckerBtn").addEventListener("click",()=>openFactChecker(false));
$("checkSelectionBtn").addEventListener("click",()=>openFactChecker(true));


// Content Safety uses its own rule manager; the existing engine is unchanged.
async function refreshContentSafetyStatus(){
  try{
    const settings=(await chrome.storage.local.get("contentSafetySettings")).contentSafetySettings;
    const mode=settings?.enabled===true;
    $("contentSafetyStatus").textContent=mode?"Enabled in settings · open to verify":"Disabled · open to enable restrictions";
  }catch{$("contentSafetyStatus").textContent="Open settings to check protection.";}
}
$("openContentSafetyBtn").addEventListener("click",async()=>{
  try{await chrome.tabs.create({url:chrome.runtime.getURL("safety.html")});window.close();}
  catch(e){message("Could not open Content Safety: "+e.message);}
});
chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes.contentSafetySettings)refreshContentSafetyStatus();});
refreshContentSafetyStatus();


// Exam timer display uses its saved absolute end time even in the popup.
let examPopupSession=null;
function renderExamPopup(){
  const s=examPopupSession;
  if(!s||!["running","paused"].includes(s.status)){$("examPopupStatus").textContent="No active study session";return;}
  const ms=s.status==="running"?Math.max(0,s.endsAt-Date.now()):s.remainingMs;
  const seconds=Math.max(0,Math.ceil(ms/1000)),clock=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
  $("examPopupStatus").textContent=s.status==="paused"?"Paused · "+clock+" remaining":seconds?"Study session · "+clock+" remaining":"Session ending…";
}
async function readExamPopup(){try{examPopupSession=(await chrome.storage.local.get("examSession")).examSession||null;renderExamPopup();}catch{$("examPopupStatus").textContent="Open Exam Mode to check the timer.";}}
$("openExamBtn").addEventListener("click",async()=>{try{await chrome.tabs.create({url:chrome.runtime.getURL("exam.html")});window.close();}catch(e){message("Could not open Exam Mode: "+e.message);}});
chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes.examSession)readExamPopup();});
readExamPopup();setInterval(renderExamPopup,1000);


// Local examination help page; no new engine permissions.
$("openGuideBtn").addEventListener("click",async()=>{
  try{await chrome.tabs.create({url:chrome.runtime.getURL("guide.html")});window.close();}
  catch(e){message("Could not open examination guide: "+e.message);}
});
