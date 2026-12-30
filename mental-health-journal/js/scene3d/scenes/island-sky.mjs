import { rng } from '../../art/math.mjs';
import { localSky, phase, shade, skyHour } from '../island-clock.mjs';
import { LAKE_EXTENT, paintLake } from './island-paint.mjs';

// A shared mask for the waterfront and its reflection. Red is distance haze,
// green is window light. The skyline has two layers, the CN Tower and the dome.
function waterfront(g, width, height) {
  const random = rng(906);
  g.scale(width / 1600, height / 200);
  const ellipse = (x, y, w, h) => {
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.fill();
  };
  const hill = (t) => Math.exp(-t * t);
  for (let layer = 0; layer < 2; layer++) {
    const colour = layer ? '#360000' : '#ac0000';
    let x = 0;
    while (x < 1600) {
      const w = 9 + Math.floor(24 * random());
      const peak = hill((x - 412) / 133) + 0.64 * hill((x - 1175) / 140);
      const h = (14 + peak * 104) * (0.34 + random() * 0.66) * (layer ? 0.72 : 1);
      g.fillStyle = colour;
      g.fillRect(x, 200 - h, w, h);
      g.fillRect(x + 4, 195 - h, w * 0.45, 6);
      if (random() < 0.23) g.fillRect(x + 6, 187 - h, 1.4, 10);
      g.fillStyle = '#f0ff00';
      for (let y = 196; y > 204 - h; y -= 5) {
        for (let i = x + 3; i < x + w - 2; i += 5) {
          if (random() < 0.32) g.fillRect(i, y, 2.3, 2);
        }
      }
      x += w + random() * 4;
    }
  }
  g.fillStyle = '#210000';
  g.fill(new Path2D('M235 200L245 72L248 18L251 72L261 200Z'));
  ellipse(248, 70, 17, 8);
  ellipse(248, 40, 5, 3);
  ellipse(177, 194, 52, 24);
  g.fillStyle = '#fffa00';
  g.fillRect(232, 68, 32, 3);
  ellipse(248, 18, 2, 2);
  g.fillStyle = '#0b0000';
  for (let x = 0; x < 1600; x += 6) ellipse(x, 200, 10, 3 + random() * 8);
  g.fillRect(0, 197, 1600, 3);
}

const lakeVertex = `
 varying vec4 clip;
 varying vec2 shore;
 void main(){
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
   clip = gl_Position;
   shore = uv;
 }
`;

// Both halves of the panorama use the same sky function. Animated wavelets
// distort its reflection, which fades into the hand-painted shallows.
const lakeFragment = `
 varying vec4 clip;
 varying vec2 shore;
 uniform sampler2D daylight,midnight,city;
 uniform vec3 visitors[3];
 uniform vec4 dock, tender;
 uniform vec2 towardCamera;
 uniform float time,night,dusk,aspect,aurora,yaw,wish,horizon;
 float hash(vec2 p){
   vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
 }
 float noise(vec2 p){
   vec2 f=fract(p); f=f*f*(3.-2.*f);
   vec2 i=floor(p);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
              mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 vec3 tone(vec3 day,vec3 sunset,vec3 dark){
   return day*(1.-dusk-night)+sunset*dusk+dark*night;
 }
 vec3 curtain(float x,float y,float offset){
   float t=time*.16+offset;
   float a=x*9.+t;
   float ridge=.42+.13*sin(a)+.086*sin(1.7*a-t*1.6)+.063*sin(a*3.+t);
   float h=y-ridge-offset*.12;
   float beam=noise(vec2(x*157.+sin(a)*3.,t))*.42+.46;
   beam+=.17*noise(vec2(x*495.+t,t));
   float veil=exp(-abs(h)*3.9)*smoothstep(-.07,.012,h)*beam;
   vec3 c=mix(vec3(.06,1.,.69),vec3(.51,.21,.99),smoothstep(.0,.36,h+offset*.12));
   return c*veil*(.73+.27*cos(13.*x+t));
 }
 vec3 sky(vec2 p){
   float x=p.x;
   float h=p.y;
   vec3 air=tone(vec3(.99,.94,.81),vec3(1.,.77,.48),vec3(.23,.42,.58));
   vec3 top=tone(vec3(.25,.69,.94),vec3(.31,.27,.61),vec3(.035,.064,.21));
   vec3 c=mix(air,top,pow(clamp(h,0.,1.),.68));
   float wisps=noise(vec2(x*6.-time*.009,h*4.))*.75+noise(vec2(x*19.,h*10.))*.25;
   c+=(1.-night)*smoothstep(.54,.78,wisps)*.24;
   vec2 grid=vec2(x*65.,h*11.);
   float seed=hash(floor(grid));
   vec2 star=fract(grid)-.5;
   c+=night*step(.75,seed)*(.73+.23*sin(time*1.8+seed*96.))
      *(1.-smoothstep(.0,.105,length(star)))*vec3(.85,.95,1.);
   if(aurora>.001) c+=aurora*(curtain(x,h,0.)*.95+curtain(1.-x,h,2.4)*.75);
   vec2 sun=vec2((x-.812)*aspect/(.21*.86),h-(.65-.37*dusk));
   float r=length(sun);
   vec3 shine=tone(vec3(1.,.8,.42),vec3(1.,.39,.09),vec3(.67,.82,1.));
   c+=shine*(.4*exp(-r*5.)+.13*exp(-r*1.6));
   float disc=1.-smoothstep(.124,.137,r);
   disc*=1.-night*(1.-smoothstep(.105,.12,length(sun-vec2(.053,.052))));
   c=mix(c,vec3(1.,.98,.82),disc);
   if(wish>=0. && wish<1.){
     vec2 d=vec2(x-.86+wish*.71,h-.94+wish*.66);
     float tail=d.y-d.x*.93;
     c+=vec3(1.,.83,.49)*exp(-abs(tail)*65.-abs(d.x)*14.)*smoothstep(-.012,.0,d.x);
     c+=vec3(1.,.95,.72)*exp(-length(d*vec2(5.,1.))*18.);
   }
   vec4 mask=texture2D(city,vec2(x,h));
   vec3 silhouette=tone(vec3(.22,.47,.56),vec3(.31,.23,.42),vec3(.055,.10,.24));
   vec3 buildings=mix(silhouette,air,mask.r*.54);
   buildings+=mask.g*vec3(1.,.67,.24)*(.12+.73*night+.5*dusk);
   return mix(c,buildings,mask.a);
 }
 void main(){
   vec2 uv=clip.xy/clip.w*.5+.5;
   float x=(uv.x-.5)*.86+.5+yaw;
   float depth=horizon-uv.y;
   if(depth<0.){
     gl_FragColor=vec4(sky(vec2(x,-depth/.21)),1.);
     return;
   }
   float ripple=noise(vec2(x*21.+time*.23,depth*210.-time*.64))-.5;
   float chop=noise(vec2(x*48.-time*.3,depth*416.+time*.62))-.5;
   vec2 reflected=vec2(x+ripple*(.023+.09*depth),abs(depth*5.5+chop*.084));
   vec3 reflection=depth<.37?sky(reflected):vec3(.0);
   vec3 water=mix(texture2D(daylight,shore).rgb,texture2D(midnight,shore).rgb,night);
   water=pow(max(water,vec3(.0)),vec3(.4545));
   water=mix(water,mix(vec3(.94,.55,.41),vec3(.34,.24,.48),smoothstep(.04,.5,depth)),dusk*.63);
   float falloff=exp(-depth*6.8)*(1.-smoothstep(.22,.37,depth));
   vec3 col=mix(water,reflection,falloff*(.81+.21*ripple));
   float path=exp(-abs(x-.812+ripple*.06)*30.);
   col+=vec3(1.,.81,.54)*path*(.14+smoothstep(.03,.46,chop)*.65)*exp(-depth*3.7);
   col+=vec3(.53,.93,1.)*smoothstep(.34,.52,chop)*(.13+.14*falloff);
   // Ripples, contact shade and a broken reflection follow each swimming bird.
   vec2 local=(shore-.5)*vec2(${LAKE_EXTENT}.0,-${LAKE_EXTENT}.0);
   // Orient the contact shade and broken wake in the local axes of the jetty and skiff.
   vec2 timber=local-dock.xy;
   vec2 plank=vec2(dot(timber,dock.zw),dot(timber,vec2(-dock.w,dock.z)));
   vec2 beyond=max(abs(plank+vec2(chop*.15,ripple*.17))-vec2(.91,.79),0.);
   float shade=1.-smoothstep(.0,.67,length(beyond));
   col*=1.-.42*shade;
   vec2 center=local-tender.xy;
   vec2 waterline=vec2(dot(center,tender.zw),dot(center,vec2(-tender.w,tender.z)));
   float edge=length(waterline*vec2(1.06,2.26));
   col*=.52+.48*smoothstep(.66,1.43,edge);
   col+=vec3(.46,.88,.94)*(.17+.17*chop)*(1.-smoothstep(.0,.075,abs(edge-.99+chop*.29)));
   float rip=cos((edge+ripple*.21)*17.-time*3.);
   col+=vec3(.53,.74,.79)*smoothstep(.9,1.,rip)*.16*(1.-smoothstep(.94,1.85,edge));
   for(int i=0;i<3;i++){
     vec2 delta=local-visitors[i].xy;
     float d2=dot(delta,delta);
     if(d2<2.56){
       float lift=visitors[i].z;
       float radius=sqrt(d2);
       float soft=1.-smoothstep(.02,.55+lift*.28,d2);
       col*=1.-soft*(.42-lift*.21);
       float ring=sin(radius*21.-time*4.+float(i)*1.7+chop*.87);
       col+=vec3(.59,.87,1.)*smoothstep(.68,1.,ring)*.18
         *smoothstep(.45,.64,radius)*(1.-smoothstep(.65,1.55,radius));
       vec3 plumage=i==0?vec3(.99,.92,.81):(i==1?vec3(.15,.49,.42):vec3(1.,.64,.12));
       vec2 reflectedBird=delta-towardCamera*(.38+lift*.55);
       reflectedBird.x+=ripple*.24;
       float shimmer=1.-smoothstep(.01,.28,dot(reflectedBird,reflectedBird));
       col=mix(col,plumage,.29*shimmer*(.74+chop));
     }
   }
   gl_FragColor=vec4(col,1.);
 }
`;

function snowfall(THREE, uniforms) {
  const random = rng(1226),
    flakes = [];
  for (let i = 0; i < 960; i++) {
    flakes.push(random() * 24 - 12, random() * 15, random() * 21 - 12);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(flakes, 3));
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
   uniform float time,pixel;
   varying float alpha;
   void main(){
     float seed=fract(position.x*6.17+position.z*.87);
     vec3 p=position;
     p.y=mod(p.y-time*(.64+seed*.94),15.)-.32;
     p.x+=.72*sin(time*.64+seed*9.)+.38*sin(p.y*1.3+time*.35);
     p.z+=.38*sin(1.4*time+position.y);
     vec4 view=modelViewMatrix*vec4(p,1.);
     gl_Position=projectionMatrix*view;
     gl_PointSize=pixel*clamp((22.+seed*58.)/max(1.,-view.z),1.2,6.);
     alpha=(.52+.43*seed)*smoothstep(-.3,.28,p.y);
   }`,
    fragmentShader: `
   varying float alpha;
   uniform float snowAmount;
   void main(){
     float r=length(gl_PointCoord-.5);
     gl_FragColor=vec4(.94,.99,1.,snowAmount*alpha*(1.-smoothstep(.13,.5,r)));
   }`,
  });
  const snow = new THREE.Points(geometry, material);
  snow.frustumCulled = false;
  snow.renderOrder = 6;
  return snow;
}

// Add snow only on upward-facing surfaces, without per-tree meshes.
function frost(material, amount, footprint = null) {
  material.customProgramCacheKey = () => (footprint ? 'island-lawn' : 'island-grain');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.powder = amount;
    if (footprint) shader.uniforms.footprint = footprint;
    shader.vertexShader =
      'varying float up;varying vec3 grainPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n grainPos=position;up=normalize(mat3(modelMatrix)*normal).y;',
      );
    shader.fragmentShader =
      `varying float up; varying vec3 grainPos;uniform float powder;
       uniform vec3 footprint;
       float mottling(vec3 cell){
        vec3 p=fract(cell*.1031);
        p+=dot(p,p.zyx+31.32);
        return fract((p.x+p.y)*p.z);
       }
       float fleck(vec3 p){
        vec3 i=floor(p),t=fract(p); t=t*t*(3.-2.*t);
        vec3 u=vec3(1,0,0),v=vec3(0,1,0),w=vec3(0,0,1);
        return mix(mix(mix(mottling(i),mottling(i+u),t.x),mix(mottling(i+v),mottling(i+u+v),t.x),t.y),
          mix(mix(mottling(i+w),mottling(i+u+w),t.x),mix(mottling(i+v+w),mottling(i+u+v+w),t.x),t.y),t.z);
       }
      ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 float pores=fleck(grainPos*28.);
 float blot=fleck(grainPos*5.);
 vec3 dye=diffuseColor.rgb;
 float wood=smoothstep(.08,.31,dye.r-dye.g)*smoothstep(.0,.14,dye.g-dye.b);
 float fibres=sin(160.*grainPos.x+124.*grainPos.y+7.*blot+pores*2.);
 dye*=.68+.31*blot+.28*pores+.091*wood*fibres;
 float cover=smoothstep(.54,.9,up+.39*(blot-.5)+.19*(pores-.5));
 diffuseColor.rgb=mix(dye,vec3(.72,.82,.96)*(.87+.16*pores),powder*cover);` +
          (footprint
            ? `
 vec2 p=(grainPos.xz-footprint.xy)/footprint.z;
 float d=dot(p,p);
 diffuseColor.rgb*=1.-.36*exp(-5.2*d)-.33*exp(-21.*d);`
            : ''),
      );
  };
}

function createSky(ctx, textures, terrain, lamps, hemisphere, sun) {
  const { THREE, reducedMotion } = ctx;
  const map = (time) =>
    textures.canvasTexture('island:lake:' + time, 1024, 1024, (g, w, h) =>
      paintLake(g, w, h, { terrain, time }),
    );
  const city = textures.canvasTexture('island:city', 2048, 256, waterfront);
  city.colorSpace = THREE.NoColorSpace;
  const uniforms = {
    daylight: { value: map('day') },
    midnight: { value: map('night') },
    city: { value: city },
    towardCamera: { value: new THREE.Vector2() },
    dock: { value: new THREE.Vector4() },
    tender: { value: new THREE.Vector4() },
    visitors: { value: Array.from({ length: 3 }, () => new THREE.Vector3()) },
    aspect: { value: 1.5 },
    horizon: { value: 0.79 },
    pixel: { value: ctx.renderer.getPixelRatio() },
    time: { value: 0 },
    snowAmount: { value: 0 },
    night: { value: 0 },
    dusk: { value: 0 },
    aurora: { value: 0 },
    yaw: { value: 0 },
    wish: { value: -1 },
  };
  const geometry = new THREE.PlaneGeometry(280, 280);
  const uv = geometry.attributes.uv;
  const remap = (v) => ((v - 0.5) * 280) / LAKE_EXTENT + 0.5;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, remap(uv.getX(i)), remap(uv.getY(i)));
  const lake = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({ uniforms, vertexShader: lakeVertex, fragmentShader: lakeFragment }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = -0.34;
  const snow = snowfall(THREE, uniforms);
  const tones = (a, b, c) => [a, b, c].map((v) => new THREE.Color(v));
  const air = tones('#eff3ff', '#ffd2bf', '#95b8ff'),
    bounce = tones('#89bf9f', '#be9687', '#384468'),
    beam = tones('#ffe9c2', '#ff995a', '#adbaff');
  let mode, start, startLevel, level, actual, lastPhase;
  let snowCover;
  let checked = -Infinity;
  let wishAt = -Infinity;
  function update(snap, t, dt) {
    // The portable viewer can pause the day without advancing while it is still.
    const now = snap.cycleTime ? snap.cycleTime() : performance.now();
    if (mode !== snap.mode) {
      mode = snap.mode;
      start = now;
      startLevel = level;
      checked = -Infinity;
    }
    if (mode === 'auto' && (t - checked >= 1 || dt === 0)) {
      actual = localSky().hour;
      checked = t;
    }
    // Use the same wall clock as the sky. The animation loop caps physics dt on
    // slow devices, so accumulating it here can leave a preset half applied.
    const elapsed = (now - start) / 1000;
    const hour = skyHour(mode, actual, elapsed);
    const target = shade(hour);
    const duration = 1.25;
    if (startLevel === undefined || reducedMotion || elapsed >= duration) level = target;
    else {
      const p = Math.max(0, elapsed / duration);
      level = startLevel + (target - startLevel) * p * p * (3 - 2 * p);
    }
    const night = Math.max(0, level - 1),
      dusk = 1 - Math.abs(level - 1);
    const lit = Math.min(1, Math.max(0, (level - 0.36) * 0.88));
    const colour = (dest, [a, b, c]) => {
      dest.copy(a);
      dest.lerp(b, Math.min(1, level));
      dest.lerp(c, night);
    };
    colour(hemisphere.color, air);
    colour(hemisphere.groundColor, bounce);
    colour(sun.color, beam);
    hemisphere.intensity = 1.18 - night * 0.31;
    sun.intensity = 2.59 - dusk * 0.76 - night * 1.83;
    sun.position.set(7 - 12 * night, 9 - 5 * dusk, 3);
    for (const [i, light] of lamps.entries()) {
      const strength = Math.max(0, Math.min(1, lit * 1.42 - (i % 5) * 0.1));
      if (light.isLight) light.intensity = strength * light.userData.power;
      else light.material.opacity = strength;
    }
    uniforms.night.value = night;
    uniforms.dusk.value = dusk;
    uniforms.aurora.value = snap.aurora ? night : 0;

    uniforms.time.value = t;
    const progress = (t - wishAt) / 3;
    uniforms.wish.value = progress < 1 ? progress : -1;
    if (reducedMotion && progress < 1) uniforms.wish.value = 0.5;
    const cover = snap.snow ? 1 : 0;
    if (snowCover === undefined || reducedMotion) snowCover = cover;
    else snowCover += (cover - snowCover) * (1 - Math.exp(-dt * 2.2));
    uniforms.snowAmount.value = Math.min(1, snowCover * 2);
    snow.visible = snowCover > 0.005;
    const current = phase(hour);
    if (lastPhase !== current || dt === 0) snap.onPhase(current);
    lastPhase = current;
    return current;
  }
  return {
    lake,
    shadows: uniforms.visitors.value,
    moor(point, angle, boat) {
      uniforms.dock.value.set(point.x, point.z, Math.cos(angle), Math.sin(angle));
      uniforms.tender.value.set(
        boat.position.x,
        boat.position.z,
        Math.cos(boat.rotation.y),
        -Math.sin(boat.rotation.y),
      );
    },
    snow,
    update,
    view(aspect, yaw, horizon = 0.79) {
      uniforms.horizon.value = horizon;
      uniforms.aspect.value = aspect;
      uniforms.yaw.value = yaw * 0.125;
      uniforms.towardCamera.value.set(Math.sin(yaw), Math.cos(yaw));
      uniforms.pixel.value = ctx.renderer.getPixelRatio();
    },
    wish: (t) => (wishAt = t),
    cover: () => snowCover,
    info: () => ({
      light: level,
      snow: snow.visible,
      aurora: uniforms.aurora.value,
      wish: uniforms.wish.value,
    }),
  };
}
export { createSky, frost };
