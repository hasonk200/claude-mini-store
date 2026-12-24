// made-up figures. now = Thu 24 Dec 14:20. left = % left, h = hours until reset, out = hours until it runs out at this pace (null = lasts)
const A=[
 {n:'Muse',left:66,h:81.7,at:'週一 00:00',s:null,c:'#6B4DE6',ink:'#fff'},
 {n:'Claude Duet',left:59.6,h:152.7,at:'週三 23:00',usd:'$297.82',s:3.4,sl:'24 小時',sh:8.65,sat:'今晚 22:59',susd:'$2.54',c:'#FF5A36',ink:'#1B0B06'},
 {n:'Codex',left:54,h:77.7,at:'週日 20:00',s:16,sl:'5 小時',sh:1.17,sat:'15:30',c:'#00A37A',ink:'#04241B'},
 {n:'Claude',left:33.6,h:18.7,at:'聽日 09:00',s:62,sl:'5 小時',sh:2.83,sat:'17:10',c:'#E8A200',ink:'#271B00'},
 {n:'Antigravity',left:13.8,h:47.7,at:'週六 14:00',out:19.2,outAt:'聽日 09:35',s:100,sl:'5 小時',sh:0,sat:'隨時用得',c:'#1C8DF0',ink:'#fff'}];
const f=v=>String(Math.round(v*10)/10);
const dur=h=>h>=24?Math.floor(h/24)+' 日 '+Math.floor(h%24)+' 小時':h>=1?Math.floor(h)+' 小時 '+Math.round(h%1*60)+' 分':Math.round(h*60)+' 分';
