// 畫面裝飾只接收場景參數；日期、文案、個人紀錄仍由 today.js 管理。
// 同一個圖案在窄版和闊版使用相同的本地座標；只有地標錨點會移動。
const p = (d, cls, extra = '') => '<path d="' + d + '" class="' + cls + '" ' + extra + '/>';
const r = (x,y,w,h,rx,cls) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" class="'+cls+'"/>';
const c = (x,y,r,cls) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" class="'+cls+'"/>';
const e = (x,y,rx,ry,cls) => '<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" class="'+cls+'"/>';
const g = (attrs, body) => '<g '+attrs+'>'+body+'</g>';

// A few roof profiles and shaded planes secure the skyline behind the landmarks.
// Keep the generation deterministic so minute ticks patch the existing SVG nodes.
export function cityLayer(w) {
  const distant = [], near = [];
  const tops=[139,116,139,86,119,100,133,113,92,129];
  let x=-12, i=0;
  while (x < w) {
    const width=[48,35,57,38,50,31,42][i%7], y=tops[i%10], end=Math.min(w,x+width);
    distant.push(p('M'+x+' 194V'+(y+8)+'h5v-8h'+(width-14)+'v12h9v'+(182-y)+'Z','far-tier'));
    if (i%5===1) distant.push(r(x+10,y-8,9,11,1,'far-tier'));
    if(i%5===2) distant.push(p('M'+(x+width*.55)+' '+(y-.5)+'l4 -14 4 14z','far-tier'));
    x=end+(i%3); i++;
  }
  x=-14; i=0;
  while (x < w) {
    const width=[49,38,65,45,31,54][i%6], y=[150,135,157,123,148,132,160,144][i%8];
    near.push(r(x,y,width,194-y,1.6,'bldg'));
    near.push(r(x+width-7,y,7,194-y,0,'facade-shade'));
    if(i%4===1) near.push(r(x+6,y-5,17,5,1,'bldg'));
    for(let j=0;j<3;j++) for(let k=0;k<Math.floor((width-12)/11);k++) {
      if((k+j+i)%4===1 || y+8+11*j>183) continue;
      near.push(r(x+6+k*11,y+8+j*11,4.8,5,.9,'win'));
    }
    x+=width+5+(i%4); i++;
  }
  return g('class="scene-skyline"',distant.join('')+near.join(''));
}
export function tree(x,i,hidden) {
  return g('class="tree'+(hidden?' is-hidden':'')+'" transform="translate('+x+' 192)"',
    e(2,.4,15,2,'ground-shade')+p('M-2 0l.2-33h4L3 0z','trunk')+
    g('class="canopy" style="animation-delay:'+(-i*.7).toFixed(1)+'s"',
      p('M-16-29q-5-12 3-20 4-5 10-4 3-7 11-5 8 2 9 11 6 2 5 11-1 11-11 13-17 5-27-6z','leaf')+
      p('M-16-35q8 7 14 1 8 6 15-1 5-2 8-9 5 15-8 21-16 7-25-1-4-3-4-11z','leaf-2')+
      p('M-7-45q3-5 8-5m4 8 4-2','leaf-vein'))+
    p('M.8-15v-13l-6-6m6 8 6-6','tree-vein'));
}
export function home(hx,{lit,sleep,silhouette,cat,zz}) {
  return g('class="home" transform="translate('+hx+' 0)"',
    e(199,194,91,3,'ground-shade')+
    r(246,72,12,35,1.5,'chimney')+r(244,70,16,4,1,'roof-edge')+
    p('M123 115l67-41 72 39v77H123z','house')+p('M235 108l31 7v75h-31z','house-side')+
    p('M107 116l78-53q3-2 6-1l21 1 75 50-3 6h-12l-75-45-76 48-14-2z','roof')+
    p('M109 117l80-53 84 51h11l-1 4h-14l-80-48-76 49z','roof-edge')+
    p('M127 119l62-39 58 37h-13l-45-27-47 29z','eave')+
    p('M202 68l66 42m-52-36 59 37','roof-seam')+
    r(166,96.5,51,15,2.5,'home-sign')+'<text x="191.5" y="107.4" class="sign-text" text-anchor="middle">HOME</text>'+
    r(131,129,57,43,2,'home-trim')+r(134,132,51,36,1,'house-win'+(lit?' is-lit':'')+(sleep?' is-dim':''))+
    p('M135 132h13l-5 16-8 9zm49 0h-8l4 13 4 4z','curtain')+silhouette+
    p('M159.5 132v37m-24-21h48','win-frame')+r(129,169,61,3,1,'sill')+
    r(207,132,32,59,2,'home-trim')+r(210,135,26,54,1,'door')+r(215,140,16,14,1.5,'door-glass')+
    p('M216 160h14v21h-14z','door-panel')+c(230,163,1.5,'knob')+r(202,188,41,3,1,'sill')+r(199,191,47,3,.5,'home-trim')+
    p('M201 130l10-5h25l9 5v3h-44z','roof-edge')+
    p('M245 141h5v6h-5z','porch-lamp')+
    p('M124 191v-3q-1-6 5-6 2-8 9-4 4-8 10-5 6-2 9 7 8-2 10 8v3z','bush')+
    p('M129 186q3-3 6-3m7-5 4 1m6 4 3 1','leaf-vein'))+cat+zz;
}
export function stop(x) {
  return g('class="stop" transform="translate('+x+' 0)"',
    e(10,193,47,2.8,'ground-shade')+p('M-3 136h59v52H-3z','shelter-pane')+
    p('M1 174l26-34h9L9 177zm32-22 8-12h4l-9 12z','glass-sheen')+
    p('M-4 132v60m60-60v60','steel-post')+r(-10,129,73,6,2.5,'station-top')+
    r(-6,135,65,2,.5,'shelter-edge')+r(12,169,33,4,1.5,'bench')+r(10,176,36,4,1.5,'bench')+
    p('M14 180v10m28-10v10','steel-post')+r(0,143,9,14,1,'route-map')+p('M2 153l2-5 3 1','route-line')+
    p('M-23 192v-56','steel-post')+r(-38,115,32,24,5,'station-top')+
    '<text x="-22" y="130.5" class="stop-text" text-anchor="middle">BUS</text>');
}
export function office(wx,{working,atWork,night,state}) {
  const lit=atWork||night?' is-lit':'';
  const windows=(x,n,on)=> Array.from({length:n},(_,i)=>
    r(x+i*13,126,10,16,1,'factory-win'+on)+p('M'+(x+i*13)+' 137h10','glazing')).join('');
  return g('class="work" transform="translate('+wx+' 0)"',
    e(1030,194,113,3,'ground-shade')+r(923,123,22,66,1,'factory-side')+
    p('M930 194v-81l37-23v18l40-22v22l40-22v22l40-22v22l35-19v105z','factory')+
    p('M929 113l38-23v18l40-22v22l40-22v22l40-22v22l36-19','factory-top')+
    p('M938 111l23-13v13zm40-2 23-13v13zm40 0 23-13v13zm40 0 23-13v13zm39 0 18-10v10z','clerestory')+
    r(930,186,192,6,0,'factory-side')+r(931,120,189,3,0,'work-eave')+
    windows(942,4,lit)+windows(1092,2,atWork?' is-lit':'')+r(940,142,56,2,.5,'factory-side')+
    r(1005,136,73,56,1.5,'door-frame')+
    (state==='work' ? r(1009,138,65,50,0,'door-open')+r(1009,138,65,16,1,'roller')+p('M1010 144h63m-63 6h63','roller-line')+r(1004,183,101,5,2,'belt')
    : r(1009,139,65,51,1,'roller')+p('M1010 148h63m-63 8h63m-63 8h63m-63 8h63m-63 8h63','roller-line'))+
    r(1001,112,63,17,3,'work-sign'+(working?' is-on':''))+
    '<text x="1032.5" y="124.3" class="work-sign-text" text-anchor="middle">WORK</text>'+
    r(1089,158,16,23,1,'utility')+p('M1092 163h10m-10 4h10m-10 4h10','roller-line')+
    r(990,179,2.8,12,1.3,'bollard')+r(1083,179,2.8,12,1.3,'bollard'));
}
export function person({facing=1,mood='' }={}) {
  const work=mood==='is-working', rest=mood==='is-break';
  const legs=g('class="leg leg-back"',p('M-6-25q4-3 8 0l-2 13-3 10h-5l1-12z','trousers-back')+p('M-8-4h6l3 3q2 2-1 3h-10z','shoe')+p('M-10 1h11','shoe-sole'))+
    g('class="leg leg-front"',p('M-1-25h8l.3 12 2 10-6 1-4-12z','pants')+p('M3-4h6l4 3q2 2-1 3H2z','shoe')+p('M2 1h11','shoe-sole'));
  const body=p('M-9-47q-6-2-8 4l-3 16q0 4 4 4l8 1 3-22z','pack')+p('M-16-37l-2 8q3 2 8 1l1-8z','pack-pocket')+
    p('M-7-48l8-3q7 1 9 7l.5 22q-7 4-21 .2l.5-18q0-6 3-8z','shirt')+p('M-7-48q7 5 6 15m1 2-2 7','strap')+
    p('M.5-49l4-3 3 1-1 6z','collar')+p('M-8-24q9 2 17 0','jacket-hem');
  const head=p('M-3-53v5q3 4 7 0l1-6z','skin-shade')+
    p('M-7-63q3-7 10-5 7 1 7 8l2.2 4-2.6 1q.5 6-4.5 6-8 0-10.5-7z','skin')+
    p('M-7-64q4-6 12-3l5 5-7-.5-4 3-1 4-4-.8z','hair')+c(-4,-56.5,2.2,'skin-shade')+
    p('M-9-62q.4-8 8-9 8-1 11 6l5 1.4q2.4.6.4 2l-8 1.3-8-1-7 2z','cap')+
    p('M1-70q4 1 5 5','cap-seam')+c(7,-58.2,.95,'eye')+p('M6-53q1.2.6 2.5-.4','smile');
  const arm = rest ? p('M-4-44q4-3 7 1l1 9 8-2 1 4-10 3q-4 0-5-3z','sleeve')+p('M11-37q5-1 5 2.2 0 2.6-4.3 3.1z','skin')+r(13,-40,7,8,1.5,'cup')+p('M20-38q5-1 3 3l-3 1','cup-handle') :
    work ? p('M-4-44q3-3 6 0l4 8 6-1 1 4-9 2q-2 0-4-3z','sleeve')+p('M12-37q6-2 5 1-1 3-4 3z','skin') :
    p('M-6-43q3-5 7-1l3 11 5 5-3 3-7-5q-3-3-5-13z','sleeve')+p('M6-28q2.8-2 4 .5l2 2q-.3 3-3 2l-3.5-2z','skin')+
    p('M3-29l3-2','jacket-hem');
  return g('class="pp '+mood+'" transform="scale('+facing+' 1)"',
    e(1,2,13,2.2,'shadow')+g('class="pp-bob"',legs+g('class="upper-body"',
      g('class="arm arm-back"',p('M1-44l6 .2 2 11-3 7-4-1 2-7z','sleeve-back')+c(4,-26.5,2.5,'skin-shade'))+
      body+head+g('class="arm arm-front"',arm))));
}
export function bus(facing,cx) {
  const wheel=x=>g('transform="translate('+x+' 187)"',c(0,0,11.8,'tyre')+c(0,0,7,'wheel-rim')+
    g('class="spin"',p('M0-4v2M3.5 2l-1.8-1m-5.2 1 1.8-1','spoke')+c(0,0,2,'wheel-nut')));
  return g('class="bus" transform="translate('+cx+' 0) scale('+facing+' 1) translate(-96 0)"',
    e(96,198,99,3,'ground-shade')+g('class="bus-body"',
      p('M190 166l60-10v24z','bus-beam')+r(27,119,71,5.5,2.7,'bus-roof')+
      p('M3 135q0-11 12-11h155q12 0 16 9l6 20v28q0 6-8 6H11q-8 0-8-8z','bus-shell')+
      p('M4 162h186v15H4z','bus-stripe')+p('M4 178h186v3q0 5-6 5H12q-8 0-8-6z','bus-skirt')+
      p('M10 136q0-5 5-5h99v29H10zm146-5h16q8 0 10 8l4 20h-30z','window-band')+
      [15,41,68,94].map(x=>r(x,134,18,22,1.5,'bus-win')).join('')+
      p('M18 151l13-16h2v5l-12 14zm30 0 12-15h2v4l-10 12z','glass-sheen')+
      // The rider's cap, shoulder, and tiny window reflection clearly read together.
      p('M72 156q0-7 7-7 6 0 7 7z','shirt')+c(79,144.7,5,'skin')+p('M73 144q.5-7 7-6 4 0 4.5 4.2l3.6 1-2 1.2z','cap')+
      p('M158 134h14q6 0 7 5l3 13h-24z','bus-win')+p('M159 148l13-14h4l-12 14z','glass-sheen')+
      r(119,131,29,51,1.8,'bus-door')+r(122,135,9.5,29,1,'bus-win')+r(135,135,9.5,29,1,'bus-win')+
      p('M133.6 132v47m-11-1h21','bus-door-seam')+r(9,165,18,2.2,1,'bus-mark')+r(9,169,11,1.7,.8,'bus-mark')+
      p('M56 171h39l7-4h10','bus-route')+r(180,165,10,4,1.6,'bus-light')+r(4,165,2.8,7,1,'tail-light')+
      r(12,182,16,2,1,'bus-mark')+r(168,181,15,2,1,'bus-mark'))+
    wheel(39)+wheel(157));
}
export function car(cls,color,y,dir) {
  const wheel=(x)=>c(x,4,6,'tyre')+c(x,4,2.8,'wheel-rim');
  return g('class="car '+cls+'" style="--y:'+y+'px"',g('transform="scale('+dir+' 1)"',
    e(1,9,37,2,'ground-shade')+
    '<path d="M-36-7l7-2 10-10q3-3 8-3h18q5 0 9 4l10 9 10 3q4 1 4 5v5h-77q-2-7 1-11z" fill="'+color+'"/>'+
    p('M-22-9l7-8q2-2 4-2h8v10zm23 0v-10h6q3 0 6 3l7 7z','car-win')+
    p('M-35 .8q38 3 75-.5v4h-76z','car-sill')+p('M-10-5h5m12 0h5','car-trim')+
    p('M33-6l6 2-1 2h-6z','car-light')+r(-35,-6,3,3.5,.6,'tail-light')+wheel(-23)+wheel(23)));
}
export function pavement(w) {
  const joints=[];
  for(let i=18;i<w;i+=48) joints.push('M'+i+' 194l-1.5 3');
  return r(0,191,w,6,0,'curb')+p(joints.join(''),'paving-joints')+r(0,196.4,w,1,0,'curb-lip')+
    r(0,232,w,8,0,'road-edge');
}

