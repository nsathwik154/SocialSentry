"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const presets=[...document.querySelectorAll(".preset")];
  let session=null,history=[],focus=false,ready=false,busy=false,refreshing=false,pending=false,selected=25;
  const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
  const num=v=>typeof v==="number"&&Number.isFinite(v)?Math.max(0,v):0;
  const time=ms=>{const sec=Math.ceil(num(ms)/1000);return Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0")};
  const longTime=ms=>{const sec=Math.floor(num(ms)/1000),h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return h?h+"h "+m+"m":m?m+"m "+s+"s":s+"s";};
  function note(value="",error=false){$("statusMessage").hidden=!value;$("statusMessage").className="notice"+(error?" error":"");$("statusMessage").textContent=value;}
  async function send(data){const reply=await chrome.runtime.sendMessage(data);if(!reply?.success)throw new Error(reply?.error||"Background engine unavailable");return reply;}
  function remaining(){return session?session.status==="running"?Math.min(num(session.remainingMs),Math.max(0,session.endsAt-Date.now())):num(session.remainingMs):selected*60000;}
  function tick(){
    const left=remaining(),total=session?num(session.durationMs):selected*60000;
    $("timerClock").textContent=time(left);
    $("ring").style.setProperty("--progress",(session&&total?Math.max(0,Math.min(100,(1-left/total)*100)):0)+"%");
    if(session?.status==="running"&&left===0&&!busy&&!refreshing){$("timerCaption").textContent="Finishing session…";refresh();}
  }
  function renderHistory(){
    const list=$("historyList");list.replaceChildren();$("historyCount").textContent=String(history.length);
    $("completedCount").textContent=String(history.filter(x=>x.status==="completed").length);
    $("totalStudy").textContent=longTime(history.reduce((sum,x)=>sum+num(x.elapsedMs),0));
    if(!history.length){list.append(el("div","empty","No study sessions logged yet."));return;}
    for(const item of history){
      const row=el("div","history-row"),info=el("div");
      const date=new Date(item.finishedAt);
      info.append(el("strong","",String(item.topic||"Study session")),el("small","",Number.isNaN(date.getTime())?"Unknown time":date.toLocaleString("en-IN")),el("small","",longTime(item.elapsedMs)+" elapsed · "+longTime(item.plannedMs)+" planned"));
      row.append(info,el("span","tag "+(item.status==="completed"?"ok":"pause"),item.status==="completed"?"Completed":"Ended early"));list.append(row);
    }
  }
  function render(){
    $("connection").textContent=ready?"Engine connected":"Engine unavailable";$("connection").className="tag "+(ready?"ok":"error");
    $("startForm").hidden=!!session;$("sessionActions").hidden=!session;
    $("startBtn").disabled=!ready||busy;
    $("pauseBtn").hidden=session?.status!=="running";$("resumeBtn").hidden=session?.status!=="paused";
    for(const id of ["pauseBtn","resumeBtn","endBtn","clearHistoryBtn"])$(id).disabled=busy||!ready||(id==="clearHistoryBtn"&&!history.length);
    const running=session?.status==="running",paused=session?.status==="paused";
    $("timerState").textContent=running?"Running":paused?"Paused":"Ready";
    $("timerState").className="tag "+(running?"ok":paused?"pause":"");
    $("timerCaption").textContent=running?"Time remaining":paused?"Timer paused":"Choose a duration";
    $("activeTopic").textContent=session?.topic||"No active session";
    $("restrictionStatus").textContent=running?(session.domains.length?"Exam restrictions active":"Timer running · no domains selected"):paused?"Exam restrictions paused":"No exam restrictions";
    $("restrictionDetail").textContent=running?(session.domains.length?session.domains.length+" selected domains temporarily restricted.":"No domains selected in Website Block Manager."):paused?"Temporary exam rules are removed while paused.":"Website rules apply during a study session.";
    $("focusNotice").textContent=focus?"Manual Focus Mode is ON. Its separate restrictions remain active even after Exam Mode pauses or ends.":"Manual Focus Mode is OFF. Exam restrictions do not alter this setting.";
    renderHistory();tick();
  }
  function adopt(reply){
    session=reply.session||null;history=Array.isArray(reply.history)?reply.history:[];focus=reply.focusEnabled===true;ready=true;render();
  }
  async function refresh(){
    if(busy||refreshing){pending=true;return;}
    refreshing=true;
    try{const was=session;const reply=await send({type:"EXAM_GET"});adopt(reply);if(was?.status==="running"&&!session&&history[0]?.status==="completed")note("Study session completed. Temporary exam restrictions have been removed.");}
    catch(e){ready=false;note(e.message,true);render();}
    finally{refreshing=false;if(pending&&!busy){pending=false;refresh();}}
  }
  async function transaction(data,success){
    if(!ready||busy)return;busy=true;note("");render();
    try{adopt(await send(data));note(success);}
    catch(e){note(e.message,true);}
    finally{busy=false;pending=false;await refresh();}
  }
  function durationChanged(){
    const value=Number($("duration").value);if(Number.isInteger(value)&&value>=1&&value<=180)selected=value;
    for(const b of presets)b.classList.toggle("selected",Number(b.dataset.minutes)===selected);tick();
  }
  for(const btn of presets)btn.addEventListener("click",()=>{$("duration").value=btn.dataset.minutes;durationChanged();});
  $("duration").addEventListener("input",durationChanged);
  $("startForm").addEventListener("submit",e=>{e.preventDefault();const minutes=Number($("duration").value);if(!Number.isInteger(minutes)||minutes<1||minutes>180){note("Choose 1–180 whole minutes.",true);return;}transaction({type:"EXAM_START",minutes,topic:$("topic").value},"Study session started.");});
  $("pauseBtn").addEventListener("click",()=>transaction({type:"EXAM_PAUSE"},"Timer paused. Temporary exam restrictions removed."));
  $("resumeBtn").addEventListener("click",()=>transaction({type:"EXAM_RESUME"},"Timer resumed."));
  $("endBtn").addEventListener("click",()=>{if(confirm("End this study session early?"))transaction({type:"EXAM_END"},"Study session ended. Temporary exam restrictions removed.");});
  $("clearHistoryBtn").addEventListener("click",()=>{if(confirm("Clear study session history? Focus Mode, privacy and screen-time history are unaffected."))transaction({type:"EXAM_CLEAR_HISTORY"},"Study history cleared.");});
  chrome.storage.onChanged.addListener((c,area)=>{if(area==="local"&&["examSession","examHistory","focusEnabled"].some(k=>k in c))refresh();});
  window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  setInterval(tick,1000);setInterval(()=>{if(!document.hidden)refresh();},10000);
  refresh();
})();
