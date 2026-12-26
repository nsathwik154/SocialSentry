"use strict";
(() => {
  // No collection or page scanning. Respond only when the extension explicitly asks.
  if (globalThis.socialSentryClaimCaptureLoaded) return;
  globalThis.socialSentryClaimCaptureLoaded = true;
  const editable = "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']";
  const elementFor = n => n?.nodeType === Node.ELEMENT_NODE ? n : n?.parentElement;
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if(message?.type !== "SOCIALSENTRY_SELECTED_CLAIM" ||
        sender.id !== chrome.runtime.id ||
        !sender.url?.startsWith(chrome.runtime.getURL(""))) return;
    try {
      const selection = window.getSelection();
      if(!selection || selection.isCollapsed || !selection.rangeCount ||
         elementFor(selection.anchorNode)?.closest(editable) ||
         elementFor(selection.focusNode)?.closest(editable)) {
        respond({text:""}); return;
      }
      // Do not read a selection that intersects an editable control.
      for(let i=0;i<selection.rangeCount;i++){
        const range=selection.getRangeAt(i);
        const ancestor=elementFor(range.commonAncestorContainer);
        if(ancestor && [...ancestor.querySelectorAll(editable)].some(el=>range.intersectsNode(el))){
          respond({text:""}); return;
        }
      }
      const text=selection.toString().trim().slice(0,3000);
      respond({text});
    } catch { respond({text:""}); }
  });
})();
