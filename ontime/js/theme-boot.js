// 開 App 第一刻就套用深淺色（喺 App 畫面出現之前），避免開機一閃白色，亦令手機狀態列顏色啱。
// 本來係 index.html 入面嘅 inline script；第 5 批加 CSP（唔准 inline script）之後搬嚟呢度，做法完全一樣。
// 呢個檔係普通 script（唔係 module），index.html 喺 <head> 直接載入，所以會喺畫面出現之前行完。
try {
  var t = localStorage.getItem('ontime-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  var dk = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').setAttribute('content', dk ? '#0B1018' : '#EEF1F5');
} catch (e) {}
