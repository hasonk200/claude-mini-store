/* A preview URL is NOT a Firebase test environment. Only the published,
   exact repository path loads a production SDK. A query cannot opt into
   production. The test lane permits an injected fake, never the real SDK. */
(function(){
  'use strict';
  const q=new URLSearchParams(location.search);
  const prod=location.origin==='https://hasonk200.github.io' &&
    /^\/claude-mini-store\/quota-tracker\/(index\.html)?$/.test(location.pathname) &&
    !q.has('quotaEnv');
  const mock=q.get('quotaEnv')==='test';
  window.QuotaRuntime=Object.freeze({
    production:prod, key:name=>!prod&&location.origin==='https://hasonk200.github.io'?'qt-preview:'+location.pathname+':'+name:name, docName:prod?'quotaTracker':'quotaTracker_test',
    firebase:()=>prod?window.firebase:(mock?window.__QUOTA_TEST_FIREBASE__:undefined),
    claude:()=>prod?window.claude:undefined
  });
  if(prod){
    for(const service of ['app','auth','firestore'])document.write('<script src="https://www.gstatic.com/firebasejs/12.19.0/firebase-'+service+'-compat.js"><'+ '/script>');
  }
})();
