"use strict";
(() => {
  // Conservative, local heuristic rules. They are not a trained image/video classifier.
  // No user data is saved or transmitted by this module.
  function normalized(value,limit=4000){
    return typeof value==="string"?value.slice(0,limit).normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g,"").replace(/\s+/g," ").trim().toLowerCase():"";
  }
  const educational=/\b(?:sexual health|sex education|sexual education|medical education|medical research|clinical (?:guidance|study|information)|anatomy (?:lesson|class|education)|health (?:education|information|advice)|content safety|parental controls|child safety|online safety|internet safety|news report|fact check|fact.checking|digital wellbeing|report (?:of|on) abuse|anti.pornography|pornography (?:prevention|research|awareness)|academic (?:study|research)|research paper|breast cancer)\b/i;
  const promotion=/\b(?:porn(?:ographic|ography)?|pornstar|pornstars|xxx\s+(?:video|videos|movies|content|clips)|sex\s+(?:video|videos|movies|clips)|(?:hardcore|explicit)\s+(?:adult|sexual)\s+(?:video|videos|content|media)|(?:adult.only|adults.only)\s+(?:video|videos|media|content|feed)|adult\s+(?:video|videos|movies|clips)|(?:watch|stream|download)\s+(?:explicit|adult.only)\s+(?:content|media|video|videos))\b/i;
  const age=/\b(?:18|18\s*years?)(?:\s*\+|\s+and\s+over|\s+or\s+older)(?=\W|$)|\b(?:adult.only|adults.only|age.restricted|for adults only|over 18 only)\b/i;
  function isAdultRating(value){
    const v=normalized(value,160);
    return /^(?:adult|adults only|mature|restricted|18\+|18|r-18|r18|rta-5042-1996-1400-1577-rta|rta)(?:\s*[,;.]\s*|$)/i.test(v);
  }
  function classifyPage({hostname="",title="",description="",heading="",rating=[]}={}){
    const rated=(Array.isArray(rating)?rating:[rating]).some(isAdultRating);
    if(rated)return {matched:true,reason:"Adult or restricted age rating declared by this page"};
    const text=normalized([title,description,heading].join(" "));
    const host=normalized(hostname,253);
    // Preserve health/education/reporting pages when matching ordinary text or hostname signals.
    if(educational.test(text))return {matched:false,reason:""};
    if(promotion.test(text))return {matched:true,reason:"Explicit adult-content wording in page title or metadata"};
    if(age.test(text)&&/\b(?:explicit|adult|nsfw|video|media|content|restricted)\b/i.test(text))
      return {matched:true,reason:"Age-restricted media wording in page title or headings"};
    // A suggestive domain is an additional heuristic, not a complete block list.
    if(/(?:porn|(?:^|[.-])xxx(?:[.-]|$))/.test(host)&&!/(?:anti[-.]?porn|pornprevention)/.test(host))
      return {matched:true,reason:"Adult-content indicator in the website address"};
    return {matched:false,reason:""};
  }
  function classifyPost(value,labels=""){
    const text=normalized(value,2700)+" "+normalized(labels,1300);
    if(educational.test(text))return {matched:false,reason:""};
    if(promotion.test(text))return {matched:true,reason:"Explicit adult-content caption or label"};
    if(age.test(text))return {matched:true,reason:"Age-restricted label"};
    if(/\bnsfw\b/.test(text)&&/\b(?:adult|explicit|sexual|restricted)\b/.test(text))
      return {matched:true,reason:"Adult-content warning label"};
    return {matched:false,reason:""};
  }
  globalThis.SocialSentryContentRules=Object.freeze({classifyPage,classifyPost});
})();
