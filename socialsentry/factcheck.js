"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const claim=$("claim"),query=$("query"),result=$("result");
  const checks=[...document.querySelectorAll(".evidence-check")];
  const rules=[
    {title:"Urgent sharing pressure",pattern:/\b(?:share (?:this )?(?:immediately|now|with everyone)|forward (?:this )?(?:to everyone|immediately|now)|before (?:it is|it's) deleted|don't (?:wait|think)|act now)\b/i,help:"Pressure to share quickly can discourage checking the original evidence."},
    {title:"Absolute or guaranteed claim",pattern:/\b(?:100\s*%\s*(?:guaranteed|true|proven)|guaranteed (?:results?|success|cure)|never fails|works every time|always works|impossible to fail|zero risk|no risk)\b/i,help:"Strong certainty needs strong evidence. Look for limitations and exceptions."},
    {title:"Discouraging verification",pattern:/\b(?:no need to (?:verify|check|fact.che[c]?k)|don't (?:verify|check the facts|question this)|do not (?:verify|question this)|just trust (?:me|us|this))\b/i,help:"A reliable claim should remain open to scrutiny and independent verification."},
    {title:"Vague authority",pattern:/\b(?:(?:experts|scientists|doctors|officials) (?:say|confirm|agree)|studies (?:say|show|prove)|research (?:shows|proves)|a study (?:says|shows|proves))\b/i,help:"Find the named expert, original research or official statement; the phrase alone is not evidence."},
    {title:"Sensational or conspiracy-style framing",pattern:/\b(?:you won't believe|they (?:don't want|dont want) you to know|the shocking truth|secret they hide|exposed at last|mainstream media won't tell you)\b/i,help:"Separate attention-grabbing framing from verifiable details and specific sources."},
    {title:"Excessive punctuation or capitalization",check:text=>/[!?]{3,}/.test(text)||((text.match(/\b[A-Z]{3,}\b/g)||[]).length>=4),help:"Formatting can attract attention, but emphasis does not establish truth. Acronyms and quotations can trigger this signal too."}
  ];
  function getSignals(text){return rules.filter(r=>r.check?r.check(text):r.pattern.test(text));}
  function createSignal(title,description,neutral=false){
    const node=document.createElement("article");node.className="signal"+(neutral?" neutral":"");
    const heading=document.createElement("strong");heading.textContent=title;
    const p=document.createElement("p");p.textContent=description;node.append(heading,p);return node;
  }
  function progress(){
    const count=checks.filter(x=>x.checked).length,pct=Math.round(count/checks.length*100);
    $("checkCount").textContent=count+" of "+checks.length+" completed";
    $("checkPercent").textContent=pct+"%";$("checkProgress").style.width=pct+"%";
  }
  function resetChecklist(){checks.forEach(c=>c.checked=false);progress();}
  function searchControls(){
    const ready=!!query.value.trim();
    $("webSearchBtn").disabled=!ready;$("factSearchBtn").disabled=!ready;
  }
  function inputChanged(){
    $("count").textContent=claim.value.length+" / 3000";
    $("analyzeBtn").disabled=!claim.value.trim();
    result.hidden=true;resetChecklist();
    query.value="";searchControls();
  }
  function analyze(){
    const value=claim.value.trim();
    if(!value)return;
    const found=getSignals(value);
    $("resultTitle").textContent=found.length?"Review these signals":"No configured signals detected";
    $("resultNote").textContent=found.length?"These are language patterns, not a verdict on the claim.":"This does not mean that the claim is true. Check the evidence anyway.";
    $("signalCount").textContent=found.length+" / "+rules.length+" signals";
    $("signalCount").className="score"+(found.length?"":" neutral");
    $("signalList").replaceChildren(...(found.length?found.map(r=>createSignal(r.title,r.help)):[createSignal("Verification still needed","Investigate the original source, date, context and independent evidence.",true)]));
    result.hidden=false;
  }
  function openSearch(factCheck){
    const keywords=query.value.trim();
    if(!keywords)return;
    const url=new URL("https://www.google.com/search");
    url.searchParams.set("q",(factCheck?"fact check ":"")+keywords);
    chrome.tabs.create({url:url.href}).catch(()=>{$("draftStatus").textContent="Could not open search. Try again.";});
  }
  claim.addEventListener("input",inputChanged);
  $("claimForm").addEventListener("submit",event=>{event.preventDefault();analyze();});
  $("demoBtn").addEventListener("click",()=>{
    claim.value="FICTIONAL EXAMPLE: FORWARD TO EVERYONE!!! This is 100% guaranteed: the imaginary Example University awards bonus marks for every share. No need to verify.";
    $("draftStatus").textContent="Fictional example for demonstration only.";inputChanged();analyze();
  });
  $("clearBtn").addEventListener("click",()=>{
    claim.value="";$("draftStatus").textContent="Avoid private or identifying information.";inputChanged();claim.focus();
  });
  checks.forEach(c=>c.addEventListener("change",progress));
  query.addEventListener("input",searchControls);
  $("copyClaimBtn").addEventListener("click",()=>{
    query.value=claim.value.trim().replace(/\s+/g," ").slice(0,250);
    searchControls();query.focus();
  });
  $("webSearchBtn").addEventListener("click",()=>openSearch(false));
  $("factSearchBtn").addEventListener("click",()=>openSearch(true));
  async function loadDraft(){
    const hash=location.hash.slice(1);
    if(hash==="manual"){
      $("draftStatus").textContent="No accessible selection. Paste the claim manually or refresh the original website and try again.";
    }else if(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(hash)){
      const key="factcheckDraft:"+hash;
      try{
        const draft=(await chrome.storage.session.get(key))[key];
        await chrome.storage.session.remove(key);
        if(typeof draft?.claim==="string"&&Date.now()-draft.createdAt<120000&&!claim.value){
          claim.value=draft.claim.slice(0,3000);
          $("draftStatus").textContent="Selected text imported. Review it before analyzing.";
          inputChanged();
        }else if(!claim.value)$("draftStatus").textContent="Selection unavailable or expired. Paste the claim manually.";
      }catch{$("draftStatus").textContent="Could not import selection. Paste the claim manually.";}
    }
    if(hash)history.replaceState(null,"",location.pathname);
  }
  inputChanged();loadDraft();
})();
