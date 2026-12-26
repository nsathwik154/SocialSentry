"use strict";
(() => {
  // Dedicated rule IDs, outside the existing Focus Mode range (10000–14999).
  const RULE_IDS = {adult:20000,gambling:20001,custom:20002,demo:20003};
  const STORAGE_KEY="contentSafetySettings", MAX_CUSTOM=200;
  // Small, local starter lists for blocking only. No requests or visits are made to these domains.
  const LISTS = {
    adult:["pornhub.com","xvideos.com","xnxx.com","xhamster.com","redtube.com","youporn.com","tube8.com","spankbang.com","onlyfans.com","chaturbate.com"],
    gambling:["bet365.com","betway.com","stake.com","1xbet.com","888casino.com","pokerstars.com","bwin.com","williamhill.com","betfair.com","22bet.com"]
  };
  const defaults={enabled:false,adult:true,gambling:true,custom:[],demo:false,scanPages:true};
  const $=id=>document.getElementById(id);
  const managedRuleIds=Object.values(RULE_IDS);
  let state={...defaults,custom:[]},busy=false,loaded=false,mismatch=false,revision=0,actualDomains=0,actualCategories=0,actualDemo=false;
  const normalizeDomain=value=>{
    if(typeof value!=="string")return null;
    let input=value.trim().toLowerCase();
    if(!input || input.length>253 || /\s|\*|@/.test(input))return null;
    try{
      if(!/^https?:\/\//i.test(input))input="https://"+input;
      const url=new URL(input);
      if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.port)return null;
      const host=url.hostname.replace(/^www\./,"").replace(/\.$/,"");
      if(host.length>253||!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host))return null;
      return host;
    }catch{return null;}
  };
  function clean(raw){
    const r=raw&&typeof raw==="object"?raw:{};
    const custom=Array.isArray(r.custom)?[...new Set(r.custom.map(normalizeDomain).filter(Boolean))].slice(0,MAX_CUSTOM):[];
    return{enabled:r.enabled===true,adult:r.adult!==false,gambling:r.gambling!==false,custom,demo:r.enabled===true&&r.demo===true,scanPages:r.scanPages!==false};
  }
  function makeRule(name,domains){
    if(!domains.length)return null;
    return{id:RULE_IDS[name],priority:2,action:{type:"block"},condition:{requestDomains:[...new Set(domains)].sort(),resourceTypes:["main_frame","sub_frame","media"]}};
  }
  function expectedRules(s){
    if(!s.enabled)return [];
    return [s.adult&&makeRule("adult",LISTS.adult),s.gambling&&makeRule("gambling",LISTS.gambling),makeRule("custom",s.custom),s.demo&&makeRule("demo",["example.com"])].filter(Boolean);
  }
  const ours=r=>managedRuleIds.includes(r.id);
  // Ignore Chrome's ordering of resource types, domains and rule objects.
  function signature(rules){
    return JSON.stringify(rules.map(r=>({id:r.id,priority:r.priority,action:r.action.type,domains:[...(r.condition.requestDomains||[])].sort(),resources:[...(r.condition.resourceTypes||[])].sort()})).sort((a,b)=>a.id-b.id));
  }
  async function read(){
    return clean((await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY]);
  }
  async function inspect(s){
    const actual=(await chrome.declarativeNetRequest.getDynamicRules()).filter(ours);
    return {mismatch:signature(actual)!==signature(expectedRules(s)),
      domains:new Set(actual.flatMap(r=>r.condition.requestDomains||[])).size,
      categories:actual.filter(r=>[RULE_IDS.adult,RULE_IDS.gambling].includes(r.id)).length,
      demo:actual.some(r=>r.id===RULE_IDS.demo)};
  }
  function setActual(snapshot){
    mismatch=snapshot.mismatch;
    actualDomains=snapshot.domains;
    actualCategories=snapshot.categories;
    actualDemo=snapshot.demo;
  }
  function msg(value="",error=false){
    const e=$("message");e.hidden=!value;e.className="message"+(error?" error":"");e.textContent=value;
  }
  function render(){
    const active=loaded&&!mismatch&&state.enabled;
    $("engineStatus").className="status"+(!loaded||mismatch?" error":active?" ok":"");
    $("engineStatus").textContent=!loaded?"Rules unavailable":mismatch?"Rule mismatch":active?"Protection enabled":"Protection disabled";
    $("masterToggle").checked=state.enabled;
    $("adultToggle").checked=state.adult;
    $("gamblingToggle").checked=state.gambling;
    $("scanToggle").checked=state.scanPages;
    $("scanStatus").textContent=loaded&&state.enabled&&state.scanPages?"Active in settings":"Off";
    $("scanStatus").className="small-badge"+(loaded&&state.enabled&&state.scanPages?" ok":"");
    $("previewBtn").disabled=busy||!loaded;
    $("masterStatus").textContent=!loaded?"Unable to read browser rules.":mismatch?"Repair protection to synchronize preferences.":active?(actualDomains?"Configured website restrictions are active.":"Enabled, but no domains are selected."):"Turn on to restrict the selected websites.";
    $("activeDomains").textContent=loaded?String(actualDomains):"—";
    $("activeCategories").textContent=loaded?String(actualCategories)+"/2":"—";
    $("customCount").textContent=loaded?String(state.custom.length):"—";
    $("customBadge").textContent=String(state.custom.length);
    $("adultCount").textContent=LISTS.adult.length+" starter domains";
    $("gamblingCount").textContent=LISTS.gambling.length+" starter domains";
    $("demoStatus").textContent=actualDemo?"Active":"Off";
    $("demoStatus").className="small-badge"+(actualDemo?" ok":"");
    const disabled=busy||!loaded;
    for(const id of ["masterToggle","adultToggle","gamblingToggle","scanToggle","domainInput","addDomainBtn"])$(id).disabled=disabled||mismatch;
    $("startDemoBtn").disabled=disabled||mismatch||state.demo;
    $("stopDemoBtn").disabled=disabled||mismatch||!state.demo;
    $("testBtn").disabled=disabled||mismatch||!active||!state.demo;
    $("repairBox").hidden=!loaded||!mismatch;
    $("repairBtn").disabled=disabled||!mismatch;
    const list=$("domainList");list.replaceChildren();
    if(!state.custom.length){const empty=document.createElement("div");empty.className="empty";empty.textContent="No custom websites added.";list.append(empty);}
    for(const domain of state.custom){
      const row=document.createElement("div");row.className="domain-row";
      const title=document.createElement("strong");title.textContent=domain;
      const button=document.createElement("button");button.type="button";button.textContent="Remove";button.disabled=disabled||mismatch;
      button.setAttribute("aria-label","Remove "+domain);
      button.addEventListener("click",()=>transaction(s=>({...s,custom:s.custom.filter(d=>d!==domain)}),"Website removed."));
      row.append(title,button);list.append(row);
    }
  }
  async function refresh(){
    if(busy)return;
    const id=++revision;
    try{
      const current=await read();
      if(id!==revision||busy)return;
      const snapshot=await inspect(current);
      if(id!==revision||busy)return;
      setActual(snapshot);state=current;loaded=true;
    }catch(e){
      if(id!==revision||busy)return;
      loaded=false;msg("Could not read Content Safety: "+e.message,true);
    }
    render();
  }
  // Persist browser rules and settings together. If saving preferences fails, restore only these rules.
  async function apply(change){
    const previous=await read(),next=clean(change(previous));
    const oldRules=(await chrome.declarativeNetRequest.getDynamicRules()).filter(ours);
    const newRules=expectedRules(next);
    if(signature(oldRules)!==signature(newRules)){
      await chrome.declarativeNetRequest.updateDynamicRules({removeRuleIds:oldRules.map(r=>r.id),addRules:newRules});
    }
    try{await chrome.storage.local.set({[STORAGE_KEY]:next});}
    catch(error){
      if(signature(oldRules)!==signature(newRules)){
        try{await chrome.declarativeNetRequest.updateDynamicRules({removeRuleIds:newRules.map(r=>r.id),addRules:oldRules});}
        catch{throw new Error("Rules changed but preferences could not be saved. Use Repair protection.");}
      }
      throw error;
    }
    setActual(await inspect(next));
    if(mismatch)throw new Error("Rules could not be confirmed. Use Repair protection.");
    state=next;
  }
  async function transaction(change,success){
    if(busy||!loaded)return false;
    busy=true;++revision;render();msg("");
    let ok=false;
    try{
      // Each settings tab uses the same exclusive web lock where supported.
      if(navigator.locks?.request){await navigator.locks.request("socialsentry-content-safety",()=>apply(change));}
      else{await apply(change);}
      msg(success);ok=true;
    }catch(e){msg(e.message||"Could not update protection.",true);}
    finally{busy=false;await refresh();}
    return ok;
  }
  $("masterToggle").addEventListener("change",e=>{
    const enabled=e.target.checked;
    transaction(s=>({...s,enabled,demo:enabled?s.demo:false}),enabled?"Content Safety enabled. Refresh previously open restricted websites if needed.":"Content Safety disabled; Focus Mode is unchanged.");
  });
  $("adultToggle").addEventListener("change",e=>{const adult=e.target.checked;transaction(s=>({...s,adult}),"Adult website settings updated.");});
  $("scanToggle").addEventListener("change",e=>{const scanPages=e.target.checked;transaction(s=>({...s,scanPages}),"Across-site filter settings updated.");});
  $("previewBtn").addEventListener("click",async()=>{try{await chrome.tabs.create({url:chrome.runtime.getURL("safety-preview.html")});}catch(e){msg("Could not open demo: "+e.message,true);}});
  $("gamblingToggle").addEventListener("change",e=>{const gambling=e.target.checked;transaction(s=>({...s,gambling}),"Gambling website settings updated.");});
  $("domainForm").addEventListener("submit",async e=>{
    e.preventDefault();const domain=normalizeDomain($("domainInput").value);
    if(!domain){msg("Enter a valid website domain such as example.com.",true);return;}
    const ok=await transaction(s=>{
      if(s.custom.includes(domain))throw new Error("Website is already on your list.");
      if(s.custom.length>=MAX_CUSTOM)throw new Error("Custom website limit reached.");
      return {...s,custom:[...s.custom,domain]};
    },"Website added: "+domain);
    if(ok)$("domainInput").value="";
  });
  $("startDemoBtn").addEventListener("click",()=>transaction(s=>({...s,enabled:true,demo:true}),"Safe demo active. Open the test website."));
  $("stopDemoBtn").addEventListener("click",()=>transaction(s=>({...s,demo:false}),"Demo restriction removed. Other settings are unchanged."));
  $("testBtn").addEventListener("click",async()=>{
    if(!state.enabled||!state.demo||mismatch)return;
    try{await chrome.tabs.create({url:"https://example.com/"});}
    catch(e){msg("Could not open test website: "+e.message,true);}
  });
  $("repairBtn").addEventListener("click",()=>transaction(s=>s,"Saved safety rules reapplied."));
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes[STORAGE_KEY]&&!busy)refresh();});
  window.addEventListener("focus",refresh);
  refresh();
})();
