import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
declare global{interface Window{MODEL_BASE64?:string;MODEL_BASE64_MAP?:Record<string,string>;MODEL_LIBRARY?:string;MODEL_SCENE_MAP?:Record<string,string>;MODEL_KEY?:string;MODEL_URL?:string;REDUCED:boolean;ReactNativeWebView?:{postMessage:(m:string)=>void}}}
const send=(type:string)=>{const msg=JSON.stringify({type});window.ReactNativeWebView?.postMessage(msg);window.parent?.postMessage(msg,'*');};
try{
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);
 renderer.setClearColor(0xffffff,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
 // Blender 5 renders with the AgX view transform; match it rather than ACES.
 renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=1.25;
 renderer.transmissionResolutionScale=1;
 document.body.appendChild(renderer.domElement);
 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(30,innerWidth/innerHeight,.001,5);
 // The .blend frames the flacon from 19 degrees of yaw and 10 degrees above
 // the cap line, so the interactive view starts there too.
 camera.position.set(.26*Math.sin(.328),.047+.26*Math.cos(Math.PI/2-.18),.26*Math.cos(.328));
 const controls=new OrbitControls(camera,renderer.domElement);
 controls.target.set(0,.047,0);controls.enablePan=false;controls.minDistance=.19;controls.maxDistance=.55;
 controls.minPolarAngle=.15;controls.maxPolarAngle=Math.PI-.15;controls.enableDamping=false;
 controls.update();controls.saveState();
 let view:THREE.Camera=camera;
 // Completed draws. The catalogue capture waits on this instead of a wall-clock
 // delay: the first frame of a cold browser compiles every shader and can take
 // longer than any fixed timeout, which is how one batch run caught BR540
 // mid-compile.
 let frameCount=0;

 // Studio rig rebuilt from the .blend: three DISK area lights around the
 // flacon, a white studio floor and a dark room above it.

 // --- studio environment ---------------------------------------------------
 // An equirect studio, not a plane rig: a metal cap only looks like metal if
 // its faces reflect a map with real structure. Dark room above, white floor
 // below, one big softbox in front of the flacon and a dim card behind the
 // camera. The cap's top plate reflects the front softbox, its front face
 // reflects the dim card, and the glass chamfers catch the floor and the sides.
 //
 // The studio is authored once on a canvas at the tones the rest of the rig was
 // matched against, then uploaded as linear half-float radiance. Keeping that
 // canvas as the source is what keeps the base frame identical to the sRGB
 // upload it replaces: every texel is converted with the same sRGB transfer
 // curve the hardware applies to an sRGB texture, so the map only gains
 // headroom above 1.0 where an HDR card is added.
 type StudioCard={u:number;v:number;rx:number;ry:number;radiance?:number[];gel?:number[];filter?:number[]};
 const studioCanvas=()=>{
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
  const context=canvas.getContext('2d')!;
  const sweep=context.createLinearGradient(0,0,0,512);
  sweep.addColorStop(0,'#1d2024');sweep.addColorStop(.3,'#33363b');
  sweep.addColorStop(.43,'#6a6c70');sweep.addColorStop(.5,'#9a9b9d');
  sweep.addColorStop(.55,'#d3d1ce');sweep.addColorStop(.64,'#f1efec');sweep.addColorStop(1,'#ffffff');
  context.fillStyle=sweep;context.fillRect(0,0,1024,512);
  const ellipse=(u:number,v:number,rx:number,ry:number,style:(strength:number)=>string)=>{
   // rx/ry are fractions of the map, not pixels.
   const x=u*1024,y=(1-v)*512,radius=rx*1024;
   context.save();context.translate(x,y);context.scale(1,(ry*512)/radius);
   const glow=context.createRadialGradient(0,0,0,0,0,radius);
   glow.addColorStop(0,style(1));
   glow.addColorStop(.5,style(.72));
   glow.addColorStop(1,style(0));
   context.fillStyle=glow;context.beginPath();context.arc(0,0,radius,0,Math.PI*2);context.fill();context.restore();
  };
  const box=(u:number,v:number,rx:number,ry:number,strength:number,tint:[number,number,number]=[255,255,255])=>ellipse(u,v,rx,ry,alpha=>`rgba(${tint[0]},${tint[1]},${tint[2]},${alpha*strength})`);
  const flag=(u:number,v:number,rx:number,ry:number,strength:number)=>ellipse(u,v,rx,ry,alpha=>`rgba(0,0,0,${alpha*strength})`);
  // Equirect u=.25 is in front of the flacon (-z), u=.75 behind the camera (+z).
  // The top plate of the cap is at grazing incidence and reflects the bright
  // front horizon, so that band has to be wide and white. The cap's front face
  // reflects the card behind the camera: keep that dark, the way the .blend's
  // studio has a flag there.
  box(.25,.56,.27,.13,1);
  box(.23,.68,.2,.12,.85);
  box(.33,.54,.1,.07,.55);
  box(.5,.55,.12,.16,.34);
  box(.55,.55,.1,.18,.6);
  box(.05,.55,.1,.18,.5);
  box(.94,.56,.1,.14,.34);
  // The lacquered body's flat side panels mirror the floor just below the
  // horizon (u~.30, v~.44) in the .blend's ortho camera; the sweep alone
  // leaves that reflection grey. This cool bounce is the light the Cycles
  // lacquer catches on the right-hand facet.
  box(.30,.44,.16,.065,1.8,[236,244,255]);
  // The .blend has a broad softbox overhead: it is what the flacon's flat
  // shoulder and cap plate mirror, and without it the shoulder sits ~25 levels
  // under the reference while the lower body is already matched.
  box(.5,.84,.46,.16,1.4,[255,248,238]);

  // Narrow vertical strips at the angle the flacon's chamfers reflect: they
  // are the crisp bright lines that make the walls read as glass.
  box(.52,.53,.055,.1,1.7);
  box(.965,.53,.05,.1,1.4);
  box(.75,.65,.12,.06,.4);
  // One narrow card behind the camera: it darkens the cap's front face without
  // swallowing the bottle's own chamfers, which reflect the sides of the map.
  flag(.76,.53,.14,.13,.7);
  flag(.02,.53,.1,.13,.22);
  return context.getImageData(0,0,1024,512);
 };
 const studioBase=studioCanvas();
 const srgbToLinear=(value:number)=>value<=.04045?value/12.92:Math.pow((value+.055)/1.055,2.4);
 const studioEnvironment=(cards:StudioCard[])=>{
  const {width,height,data}=studioBase;
  // Data rows upload bottom-up (v=0 is the canvas' last row, the white floor).
  const linear=new Float32Array(width*height*3);
  for(let y=0;y<height;y++){
   for(let x=0;x<width;x++){
    const source=((height-1-y)*width+x)*4,target=(y*width+x)*3;
    linear[target]=srgbToLinear(data[source]/255);
    linear[target+1]=srgbToLinear(data[source+1]/255);
    linear[target+2]=srgbToLinear(data[source+2]/255);
   }
  }
     for(const card of cards){
   // The same radial profile the canvas cards use: full at the centre, .72 at
   // half radius, zero at the rim. `gel` replaces the map with a filtered
   // source of that colour (a colour filter over the softbox, so it can darken
   // channels as well as lift them); `radiance` adds light on top.
   const {u,v,rx,ry,radiance,gel,filter}=card;
   const x0=Math.max(0,Math.floor((u-rx)*width)),x1=Math.min(width,Math.ceil((u+rx)*width));
   const y0=Math.max(0,Math.floor((v-ry)*height)),y1=Math.min(height,Math.ceil((v+ry)*height));
   for(let y=y0;y<y1;y++){
    const dv=((y+.5)/height-v)/ry;
    for(let x=x0;x<x1;x++){
     const du=((x+.5)/width-u)/rx,radius=Math.hypot(du,dv);
     if(radius>=1)continue;
     const weight=radius<=.5?1-.56*radius:1.44*(1-radius);
     const target=(y*width+x)*3;
     if(filter){
      for(let c=0;c<3;c++)linear[target+c]*=1-weight*(1-filter[c]);
     }
     if(gel){
      const keep=1-weight;
      linear[target]=linear[target]*keep+gel[0]*weight;
      linear[target+1]=linear[target+1]*keep+gel[1]*weight;
      linear[target+2]=linear[target+2]*keep+gel[2]*weight;
     }
     if(radiance){
      linear[target]+=weight*radiance[0];
      linear[target+1]+=weight*radiance[1];
      linear[target+2]+=weight*radiance[2];
     }
    }
   }
  }
  const pixels=new Uint16Array(width*height*4);
  for(let i=0;i<width*height;i++){
   pixels[i*4]=THREE.DataUtils.toHalfFloat(linear[i*3]);
   pixels[i*4+1]=THREE.DataUtils.toHalfFloat(linear[i*3+1]);
   pixels[i*4+2]=THREE.DataUtils.toHalfFloat(linear[i*3+2]);
   pixels[i*4+3]=THREE.DataUtils.toHalfFloat(1);
  }
  const texture=new THREE.DataTexture(pixels,width,height,THREE.RGBAFormat,THREE.HalfFloatType);
  texture.colorSpace=THREE.LinearSRGBColorSpace;
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
 };
 const pmrem=new THREE.PMREMGenerator(renderer);
 const environmentTexture=(cards:StudioCard[])=>pmrem.fromEquirectangular(studioEnvironment(cards)).texture;
 scene.environment=environmentTexture([]);
 scene.environmentIntensity=.9;
 // The crystal's shoulder band is brighter in the reference than a studio
 // clamped at white can express. Probing the map shows the rounded fillet
 // mirrors u≈.19, v≈.70 with a ~4% Fresnel weight, so the clear flacons need
 // roughly 8× white there — which is exactly what an sRGB canvas cannot store.
 // The same direction is mirrored by the opaque OUD chamfer, whose flat facet
 // reflects the card at its full ~12% dielectric weight (measured +79 R), a
 // band the reference does not have. So the room keeps the base map and the
 // untinted crystal carries the same map plus one HDR softbox: a separate
 // studio for the crystal, not a scene-wide lift.
 const crystalCard:StudioCard={u:.19,v:.70,rx:.03,ry:.05,radiance:[40,26,3]};
 // The right wall mirrors u≈.30, v≈.44. A cool filter there trims the last two
 // levels of the wall's green and blue without touching the centre's mirror
 // (u≈.50, measured unchanged) or the shoulder's softbox.
 const crystalWall:StudioCard={u:.30,v:.44,rx:.10,ry:.10,filter:[1,.95,.93]};
 const crystalTarget=environmentTexture([crystalCard,crystalWall]);
 // Tinted crystal: the reference band there is amber-filtered light. An
 // additive card can only whiten it (measured: +29 R bought +13 G and +17 B,
 // because AgX desaturates any bright red), so the card is spectral instead:
 // over the band's mirror sweep it multiplies the flacon's own transmitted
 // channel by 2.4 and cuts the others to .4/.1, then adds a small term of that
 // channel. That is the studio seen through this glass's attenuation; hard-coding
 // amber would paint a pink band on the blue and green editions, so the card is
 // derived from the tint and cached per colour. For Kurky's amber it is exactly
 // [2.4,.4,.1]+[10,0,0], which takes the band from 204/174/151 to 233/175/152
 // against the reference 238/168/135. The support stops short of the right
 // wall's azimuth, so the wall keeps the plain studio (217/179/171 vs 208/177/166).
 const tintStudios=new Map<string,THREE.Texture>();
 const tintStudio=(tint:THREE.Color)=>{
  const key=tint.getHexString();
  const cached=tintStudios.get(key);if(cached)return cached;
  const channels=[tint.r,tint.g,tint.b];
  const rank=[0,1,2].sort((a,b)=>channels[b]-channels[a]);
  // Two contributions. The first is a wide, cool filter over the band's whole
  // mirror sweep that removes the neutral studio light desaturating it (its
  // dominant channel untouched). The second is the spectral lobe: a wide strip
  // centred higher than the wall's mirror, amplifying the tint's own channel.
  // Spreading the lobe over area instead of peak is what keeps AgX out of its
  // desaturation knee — the same radiance stacked at one point bought +2 B per
  // +1 R (measured), this shape buys about +0.4.
  const desaturate=[0,0,0];desaturate[rank[0]]=1;desaturate[rank[1]]=.3;desaturate[rank[2]]=.15;
  const filter=[0,0,0];filter[rank[0]]=2.4;filter[rank[1]]=.4;filter[rank[2]]=.1;
  const radiance=[0,0,0];radiance[rank[0]]=5;
  const texture=environmentTexture([
   {u:.19,v:.72,rx:.45,ry:.30,filter:desaturate},
   {u:.19,v:.74,rx:.45,ry:.30,filter,radiance},
  ]);
  tintStudios.set(key,texture);
  return texture;
 };
 // The OUD chamfer mirrors the same direction at a lacquer's dielectric weight.
 // Filtering R/G there (a cool gel on that part of the map) brings its band
 // down to the reference without touching the right facet, which mirrors a
 // different part of the studio (u≈.30, v≈.44).
 const lacquerCard:StudioCard={u:.19,v:.70,rx:.04,ry:.07,filter:[.15,.4,1]};
 const lacquerTarget=environmentTexture([lacquerCard]);
 // The collar is the same polished cap finish, but in the .blend it sits in the
 // cap's shadow. Its front face mirrors one narrow band of the studio behind the
 // camera: blanking u .78, v .45 moves the neck 16 levels and the cap plate 36,
 // while every other region stays put — the two meshes share that reflection.
 // A warm filter over the band in the collar's own copy of the studio closes the
 // last blue excess (Kurky's neck +11 B → +7) without the cap losing its matched
 // highlight; the copy is otherwise the base map, so no-card parity is scored on
 // the shared studio exactly as before.
 const collarCard:StudioCard={u:.78,v:.45,rx:.24,ry:.15,filter:[1,.96,.74]};
 const collarTarget=environmentTexture([collarCard]);
 // The .blend lights the bottle with three DISK area lights at 3 W, 4 W and
 // 2 W. RectAreaLights recreate their soft, shaped highlights on metal and
 // glass edges; the scale below is tuned against the Cycles frame.
 RectAreaLightUniformsLib.init();
 const areaLight=(position:number[],size:number,energy:number,height=size)=>{
  // The environment carries the key; the area lights are the crisp edge strips.
  const light=new THREE.RectAreaLight(0xffffff,energy*1.1,size,height);
  light.position.fromArray(position);light.lookAt(0,.05,0);scene.add(light);
 };
 areaLight([-.12,-.08,.18],.12,3);
 areaLight([.12,.06,.16],.1,4);
 areaLight([0,.12,.14],.12,2);
 // A low right-hand fill lifts the right chamfer the way the .blend's floor
 // bounce does; without it that facet reads as a grey wall.
 areaLight([.17,-.02,.05],.11,1.6);
 // The .blend frame's lacquer front is not flatly lit: it runs from dark navy
 // at the upper left to a lit blue at the lower right, and the same broad
 // source is what the side panel mirrors. A large low-right card supplies
 // that gradient without touching the cap's top plate.
 areaLight([.17,-.075,.19],.17,2.4,.14);
 // Tall narrow strips just outside each chamfer: they draw the bright vertical
 // lines that read as glass edges.
 areaLight([-.2,.035,.08],.022,8,.22);
 areaLight([.2,.035,.08],.022,8,.22);
 // The Cycles backdrop is the studio floor receding to the horizon: grey at the
 // top of the frame, white where the flacon sits. A perspective sweep would
 // flatten under the .blend's orthographic camera, so draw the gradient in
 // screen space instead — behind the glass, so it still refracts.
 // The backdrop already is the studio floor, photographically. Rather than put a
 // second, differently shaded floor in front of it, each backdrop fragment
 // reconstructs the floor point beneath it and evaluates the footprint's shadow
 // there. Two things follow: the shadow has correct parallax as the viewer
 // orbits, and it exists inside the transmission buffer, so a glass foot
 // refracts a shadowed floor instead of a flat bright sweep. That is what the
 // base treatments were painting back, one bottle at a time.
 const floorUniforms={
  uInvViewProj:{value:new THREE.Matrix4()},
  uHalf:{value:new THREE.Vector2(.029,.029)},
  uBlock:{value:.32},
  uCast:{value:.7},
  uCastOffset:{value:new THREE.Vector2(-.012,-.008)},
  uTint:{value:new THREE.Color(1,1,1)},
 };
 const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
  depthTest:false,depthWrite:false,toneMapped:false,
  // Authored in display space: the backdrop is a photograph of a lit floor, not
  // a surface the renderer should re-light or tone-map.
  uniforms:floorUniforms,
  // Unproject the near and far points of this pixel's ray. Starting at the
  // camera origin only works for a perspective camera: an orthographic ray is
  // offset per pixel and does not pass through that origin, which put the
  // contact shadow off the floor in the catalogue frame.
  vertexShader:'varying vec2 vUv;varying vec3 vStart;varying vec3 vRay;uniform mat4 uInvViewProj;void main(){vUv=uv;vec4 near=uInvViewProj*vec4(position.xy,-1.,1.);vec4 far=uInvViewProj*vec4(position.xy,1.,1.);vStart=near.xyz/near.w;vRay=far.xyz/far.w-vStart;gl_Position=vec4(position.xy,1.,1.);}',
  // The reference studio sweep is a photographic ramp: the frame reads ~119
  // at the top and climbs almost linearly to ~250 just below the flacon, then
  // sits at 240-250 across the foreground. A linear mix of three colours
  // flattened the middle by 20-30 levels, so sample the ramp at the levels the
  // reference actually has and write them straight out (this material is not
  // tone-mapped or colour-managed). The faint lift at the lower right is the
  // key spilling across the floor.
  fragmentShader:[
   'varying vec2 vUv;varying vec3 vStart;varying vec3 vRay;',
   'uniform vec2 uHalf;uniform float uBlock;uniform float uCast;uniform vec2 uCastOffset;uniform vec3 uTint;',
   'float sweep(float t){float v=mix(244.,240.,smoothstep(0.,.08,t));v=mix(v,250.,smoothstep(.08,.27,t));v=mix(v,240.,smoothstep(.27,.38,t));v=mix(v,225.,smoothstep(.38,.46,t));v=mix(v,202.,smoothstep(.46,.55,t));v=mix(v,178.,smoothstep(.55,.65,t));v=mix(v,158.,smoothstep(.65,.74,t));v=mix(v,138.,smoothstep(.74,.84,t));v=mix(v,119.,smoothstep(.84,.93,t));v=mix(v,112.,smoothstep(.93,1.,t));return v/255.;}',
   'float rounded(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}',
   'void main(){',
   ' float t=clamp(vUv.y,0.,1.);',
   ' vec3 c=vec3(sweep(t))+vec3(.045)*smoothstep(.32,0.,t)*smoothstep(.35,1.,vUv.x);',
   // Where this pixel's ray meets the floor plane: the footprint blocks it. The
   // 1.5 mm penumbra keeps the contact as crisp as the flacon's own foot.
   ' if(vRay.y<-.0001){',
   '  float hit=-vStart.y/vRay.y;',
   '  if(hit>0.){',
   '   vec2 p=(vStart+vRay*hit).xz;',
   // The occlusion reaches past the footprint and fades over ~1 cm: a glass
   // foot refracts the floor just outside its own rim, and a hard core edge put
   // a bright ring there that read as a white outline around the base.
   '   float core=1.-smoothstep(-.010,.002,rounded(p,uHalf+.002,.008));',
   // The key that lights the facets throws the footprint's shadow to the left;
   // it only applies outside the core, which is already occluded.
   '   float spill=(1.-smoothstep(0.,.016,rounded(p-uCastOffset,uHalf*1.02,.008)))*(1.-core);',
   '   float k=max(core*(1.-uBlock),spill*(1.-uCast));',
   // The floor takes the body's colour only where the body darkens it.
   '   c*=(1.-k)*mix(vec3(1.),uTint,.18*smoothstep(0.,.35,k));',
   '  }',
   ' }',
   ' gl_FragColor=vec4(c,1.);',
   '}',
  ].join('\n'),
 }));
 backdrop.frustumCulled=false;backdrop.renderOrder=-1;backdrop.visible=false;scene.add(backdrop);

 const grainBytes=new Uint8Array(128*128*4);
 let seed=3107;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<128*128;i++){const v=185+Math.floor(random()*70);grainBytes.set([v,v,v,255],i*4);}
 const grain=new THREE.DataTexture(grainBytes,128,128,THREE.RGBAFormat);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(9,12);grain.needsUpdate=true;
 const lacquer=new THREE.MeshPhysicalMaterial({color:0x111112,roughness:.39,metalness:0,clearcoat:.12,clearcoatRoughness:.34,bumpMap:grain,bumpScale:.0000025,roughnessMap:grain});
 const polymer=new THREE.MeshPhysicalMaterial({color:0x171719,roughness:.4,clearcoat:.08,clearcoatRoughness:.45});
 const paper=new THREE.MeshStandardMaterial({color:0xf4f3f0,roughness:.92});


 let cap:THREE.Object3D|undefined,actuator:THREE.Object3D|undefined,nozzle:THREE.Object3D|undefined;
 let capRest=new THREE.Vector3(),capRotation=new THREE.Quaternion(),buttonRest=0;
 let capValue=0,capTarget=0,capFrom=0,capStart=-10000,pressStart=-10000,scheduled=false;
 const fineCount=2800,cloudCount=140,count=fineCount+cloudCount;
 const xyz=new Float32Array(count*3),sizes=new Float32Array(count),alpha=new Float32Array(count);
 const births=new Float32Array(count),lifetimes=new Float32Array(count),speeds=new Float32Array(count),angles=new Float32Array(count*2),phases=new Float32Array(count);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(xyz,3));geometry.setAttribute('packetSize',new THREE.BufferAttribute(sizes,1));geometry.setAttribute('packetAlpha',new THREE.BufferAttribute(alpha,1));
 // Particles represent unresolved scattering packets, not enlarged water beads.
 const mistMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.NormalBlending,toneMapped:false,
  uniforms:{pixelScale:{value:innerHeight*renderer.getPixelRatio()/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))},mistColor:{value:new THREE.Color(.67,.68,.71)}},
  vertexShader:`attribute float packetSize;attribute float packetAlpha;uniform float pixelScale;varying float opacity;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(packetSize*pixelScale/max(.02,-p.z),.35,52.);opacity=packetAlpha;}`,
  fragmentShader:`precision highp float;varying float opacity;uniform vec3 mistColor;float noise(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);float soft=exp(-r*5.)*(1.-smoothstep(.5,1.,r));float textureVariation=.85+.15*noise(gl_PointCoord*35.);float a=opacity*soft*textureVariation;if(a<.0006)discard;gl_FragColor=vec4(mistColor,a);}`
 });
 const mist=new THREE.Points(geometry,mistMaterial);mist.frustumCulled=false;mist.visible=false;scene.add(mist);
 let sprayOrigin=new THREE.Vector3();
 function request(){if(!scheduled){scheduled=true;requestAnimationFrame(draw);}}
 function draw(now:number){
  scheduled=false;
  const t=window.REDUCED?1:Math.min(1,Math.max(0,(now-capStart)/620));
  const eased=t*t*(3-2*t);capValue=capFrom+(capTarget-capFrom)*eased;
  if(cap){cap.position.copy(capRest);cap.position.y+=Math.min(capValue*1.75,1)*.027;cap.position.x+=Math.max(0,(capValue-.57)/.43)*.059;cap.quaternion.copy(capRotation);cap.rotateZ(-.075*Math.max(0,(capValue-.57)/.43));}
  const age=(now-pressStart)/1000;
  const stroke=age<0?0:age<.075?age/.075:age<.19?1:age<.34?1-(age-.19)/.15:0;
  if(actuator)actuator.position.y=buttonRest-.0022*stroke;
  mist.visible=age>=.045&&age<1.05&&!window.REDUCED;
  if(mist.visible){
   for(let i=0;i<count;i++){
    const time=age-births[i],life=lifetimes[i];
    if(time<0||time>life){alpha[i]=0;continue;}
    const normalized=time/life,drag=23+(i<fineCount?8*phases[i]/(Math.PI*2):0);
    const travel=speeds[i]*(1-Math.exp(-drag*time))/drag;
    const entrain=Math.pow(normalized,1.3)*.003;
    xyz[i*3]=sprayOrigin.x+angles[i*2]*travel+Math.sin(phases[i]+time*21)*entrain;
    xyz[i*3+1]=sprayOrigin.y+angles[i*2+1]*travel+Math.cos(phases[i]+time*17)*entrain-.007*time*time;
    xyz[i*3+2]=sprayOrigin.z+travel;
    const fade=Math.min(time/.025,1)*Math.pow(1-normalized,1.35);
    alpha[i]=fade*.11;
    sizes[i]=(i<fineCount?.00007+phases[i]*.000015:.004+normalized*.012)*(1+normalized*.5);
   }
   geometry.attributes.position.needsUpdate=true;geometry.attributes.packetSize.needsUpdate=true;geometry.attributes.packetAlpha.needsUpdate=true;
  }
  view.updateMatrixWorld();
  floorUniforms.uInvViewProj.value.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse).invert();
  renderer.render(scene,view);
  frameCount++;
  if(t<1||age<1.05)request();
 }
 function command(event:MessageEvent){
  let data;try{data=typeof event.data==='string'?JSON.parse(event.data):event.data;}catch{return;}
  if(data?.type==='cap'){capFrom=capValue;capTarget=data.open?1:0;capStart=performance.now();request();}
  if(data?.type==='reset'){controls.reset();request();}
  if(data?.type==='reduced'){window.REDUCED=!!data.value;request();}
  if(data?.type==='spray'&&capValue>.99&&performance.now()-pressStart>1100){
   scene.updateMatrixWorld(true);nozzle?.getWorldPosition(sprayOrigin);sprayOrigin.y-=.0015;
   for(let i=0;i<count;i++){
    const angle=random()*Math.PI*2,radius=Math.sqrt(-2*Math.log(Math.max(random(),.001)))*.075;
    angles[i*2]=Math.cos(angle)*Math.min(radius,.25);angles[i*2+1]=Math.sin(angle)*Math.min(radius,.25);
    births[i]=.05+.15*(random()+random())/2;lifetimes[i]=.4+random()*.36;speeds[i]=3.3+random()*1.5;phases[i]=random()*Math.PI*2;
   }
   pressStart=performance.now();send('sprayed');request();
  }
 }
 window.addEventListener('message',command);document.addEventListener('message',command as EventListener);
 controls.addEventListener('change',request);
 window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);mistMaterial.uniforms.pixelScale.value=innerHeight*renderer.getPixelRatio()/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));if(innerWidth&&/catalogue/.test(location.hash))catalogueFraming();request();});
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();send('error');});

 // Glass catalogue models render against a real sweep: three's transmission
 // pass samples opaque geometry and the scene background, so a transparent
 // canvas would make the glass read as flat white.
 let framedHeight=0;
 function installStudio(model?:THREE.Object3D){
   backdrop.visible=true;
  camera.fov=30;
  // Frame each edition from its own bounds: the library runs from the 95 mm
  // flacon to the 132 mm Cologne bottle, and one fixed camera crops the tall
  // ones. 1.47 reproduces the .blend's margin around the standard flacon.
  const box=new THREE.Box3();
  if(model)box.setFromObject(model);
  const size=box.isEmpty()?new THREE.Vector3(.059,.095,.059):box.getSize(new THREE.Vector3());
  const center=box.isEmpty()?new THREE.Vector3(0,.047,0):box.getCenter(new THREE.Vector3());
  const aspect=innerWidth/innerHeight;
  const extent=Math.max(size.y,size.x/Math.max(aspect,.5));
  const distance=Math.max(.2,extent*1.47/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))));
  framedHeight=size.y;
  const direction=new THREE.Vector3(.087,.045,.252).normalize();
  camera.position.copy(center).addScaledVector(direction,distance);camera.updateProjectionMatrix();
  controls.target.copy(center);controls.minDistance=distance*.65;controls.maxDistance=distance*2.1;
  controls.minPolarAngle=.5;controls.maxPolarAngle=Math.PI/2-.02;
  controls.update();controls.saveState();
 }

 // Matched-framing capture: #catalogue renders with the .blend's own ortho
 // camera (127.629 mm sensor, 700x850) so a screenshot can be compared with a
 // Cycles frame pixel for pixel. Normal use keeps the orbit camera.
 const catalogueFraming=()=>{
  // The .blend's ortho window is 127.6 mm, which frames the 95 mm flacon with
  // the reference margin. The library also carries 132 mm Cologne bottles, and
  // that window cut their shoulders off; open the window with the model's own
  // height so every edition is framed whole, while the reference flacons keep
  // the exact matched scale.
  const fitHeight=Math.max(.127629,framedHeight*1.34);
  const aspect=innerWidth/innerHeight;
  const scale=aspect>=1?Math.max(.127629,fitHeight*aspect):fitHeight;
  const halfHeight=aspect>=1?scale/(2*aspect):scale/2,halfWidth=halfHeight*aspect;
  const ortho=new THREE.OrthographicCamera(-halfWidth,halfWidth,halfHeight,-halfHeight,.001,5);
  ortho.position.set(.085,.1,.25);
  // Blender (x, y, z) maps to three (x, z, -y); the camera looks down the
  // .blend's local -Z, which is this direction in three's space.
  const direction=new THREE.Vector3(-.3157,-.1957,-.9285).normalize();
  ortho.lookAt(ortho.position.clone().add(direction));
  ortho.updateProjectionMatrix();
  controls.enabled=false;
  view=ortho;
  // The ortho window is switched here, after the loader's last frame was
  // scheduled: ask for one more draw or the screenshot keeps the perspective
  // frame the app rendered a moment earlier.
  request();
 };

 // --- shoulder fillet ------------------------------------------------------
 // The exported flacon body meets its neck through one straight eight-quad
 // chamfer. Its normal is fixed at ~17 degrees off vertical, so the whole band
 // faces the dark top of the studio map and reads as one flat grey plane,
 // while the reference's rounded crystal shoulder breaks into a bright band at
 // grazing angles. Rebuild that ring as a convex fillet: subdivide the chamfer
 // into rings and push the middle outward, so the normals sweep from the body
 // wall (horizontal, facing the bright horizon) up to the neck. The geometry
 // is shared by every edition, so this runs once per BufferGeometry.
 const filletDone=new Set<string>();
 function roundShoulder(geometry:THREE.BufferGeometry){
  if(filletDone.has(geometry.uuid))return;
  filletDone.add(geometry.uuid);
  const pos=geometry.getAttribute('position') as THREE.BufferAttribute|undefined;
  const nrm=geometry.getAttribute('normal') as THREE.BufferAttribute|undefined;
  const index=geometry.getIndex();
  if(!pos||!nrm||!index)return;
  const P=pos.array as Float32Array,N=nrm.array as Float32Array;
  const I=index.array;
  let maxY=0;for(let i=1;i<P.length;i+=3)if(P[i]>maxY)maxY=P[i];
  if(maxY<.03)return;
  const yA=maxY*.883,yB=maxY*.9705,tol=maxY*.004;
  const radius=(i:number)=>Math.max(Math.abs(P[i*3]),Math.abs(P[i*3+2]));
  const inA=new Set<number>(),inB=new Set<number>();
  for(let i=0;i<P.length/3;i++){
   const y=P[i*3+1],r=radius(i);
   if(Math.abs(y-yA)<tol&&r>maxY*.30)inA.add(i);
   if(Math.abs(y-yB)<tol&&r>maxY*.06&&r<maxY*.20)inB.add(i);
  }
  if(inA.size<6||inB.size<6)return;
  // Every chamfer triangle has two vertices on one ring and one on the other.
  // Subdivide each triangle into strips along its A->B edges; strip edges line
  // up across shared edges, so the eight flat quads become a ring of curved
  // facets without depending on the quad topology (the chamfer is split on
  // diagonals, so a quad walk is not reliable).
  const rings=7;
  const drop=new Set<number>();
  const extraP:number[]=[],extraN:number[]=[],extraU:number[]=[],extraTris:number[]=[];
  const uv=geometry.getAttribute('uv') as THREE.BufferAttribute|undefined;
  let base=P.length/3;
  const posOf=(i:number)=>[P[i*3],P[i*3+1],P[i*3+2]];
  for(let t=0;t<I.length;t+=3){
   let p=[I[t],I[t+1],I[t+2]];
   const aCount=p.filter(i=>inA.has(i)).length,bCount=p.filter(i=>inB.has(i)).length;
   if(aCount+bCount!==3||!aCount||!bCount)continue;
   drop.add(t);
   // Cyclic rotation keeps the winding: put the lone vertex last (2A+1B) or
   // first (1A+2B) so one parameter runs edge-to-apex in both cases.
   if(aCount===2){while(!inB.has(p[2]))p=[p[1],p[2],p[0]];}
   else{while(!inA.has(p[0]))p=[p[1],p[2],p[0]];}
   const A0=posOf(p[0]),A1=posOf(p[1]),AP=posOf(p[2]);
   const rA=Math.max(Math.abs(A0[0]),Math.abs(A0[2])),rB=Math.max(Math.abs(AP[0]),Math.abs(AP[2]));
   // Quarter-round: vertical tangent where the shoulder leaves the body wall,
   // horizontal where it meets the neck. Scaling the linear interpolation by
   // this profile keeps the ring inside the chamfer's envelope (no lip) while
   // turning its normal from the bright horizon up to the dark cap.
   const ring=(t:number,s:number)=>{
    const bx=A0[0]+(A1[0]-A0[0])*s,by=A0[1]+(A1[1]-A0[1])*s,bz=A0[2]+(A1[2]-A0[2])*s;
    const x0=bx+(AP[0]-bx)*t,y0=by+(AP[1]-by)*t,z0=bz+(AP[2]-bz)*t;
    const rLin=rA+(rB-rA)*t;
    const scale=rLin>.001?(rB+(rA-rB)*Math.cos(Math.PI*t*.5))/rLin:1;
    return [x0*scale,y0,z0*scale];
   };
   const rows:number[][]=[];
   for(let k=0;k<=rings;k++){
    const tt=k/rings,l=ring(tt,0),m=ring(tt,1);
    rows.push([base++,base++]);
    extraP.push(l[0],l[1],l[2],m[0],m[1],m[2]);
    const eps=.04,ta=ring(Math.min(1,tt+eps),0),tb=ring(Math.max(0,tt-eps),0);
    const px=tb[0]-ta[0],py=tb[1]-ta[1],pz=tb[2]-ta[2];
    const sx=m[0]-l[0],sy=m[1]-l[1],sz=m[2]-l[2];
    let nx=py*sz-pz*sy,ny=pz*sx-px*sz,nz=px*sy-py*sx;
    const nl=Math.hypot(nx,ny,nz)||1;nx/=nl;ny/=nl;nz/=nl;
    const ox=(l[0]+m[0])*.5,oz=(l[2]+m[2])*.5,rad=Math.hypot(ox,oz)||1;
    if(nx*ox/rad+nz*oz/rad<0){nx=-nx;ny=-ny;nz=-nz;}
    extraN.push(nx,ny,nz,nx,ny,nz);
    if(uv){
     const i0=p[0],i1=p[2];
     extraU.push(uv.getX(i0)+(uv.getX(i1)-uv.getX(i0))*tt,uv.getY(i0)+(uv.getY(i1)-uv.getY(i0))*tt,uv.getX(i0)+(uv.getX(i1)-uv.getX(i0))*tt,uv.getY(i0)+(uv.getY(i1)-uv.getY(i0))*tt);
    }
   }
   // Keep the chamfer's facing: test the first strip against the original
   // triangle's normal and flip the strip winding when needed.
   const q0=ring(0,0),q1=ring(0,1),q2=ring(1/rings,1);
   const ex=q1[0]-q0[0],ey=q1[1]-q0[1],ez=q1[2]-q0[2];
   const fx=q2[0]-q0[0],fy=q2[1]-q0[1],fz=q2[2]-q0[2];
   const ref=N[p[0]*3]* (ey*fz-ez*fy) + N[p[0]*3+1]*(ez*fx-ex*fz) + N[p[0]*3+2]*(ex*fy-ey*fx);
   const flip=ref<0;
   for(let k=0;k<rings;k++){
    const [l0,m0]=rows[k],[l1,m1]=rows[k+1];
    if(flip)extraTris.push(l0,m1,m0,l0,l1,m1);
    else extraTris.push(l0,m0,m1,l0,m1,l1);
   }
  }
  if(!extraTris.length)return;
  const oldCount=P.length/3;
  const newP=new Float32Array(P.length+extraP.length);newP.set(P);newP.set(extraP,P.length);
  const newN=new Float32Array(N.length+extraN.length);newN.set(N);newN.set(extraN,N.length);
  const kept:number[]=[];
  for(let t=0;t<I.length;t+=3)if(!drop.has(t))kept.push(I[t],I[t+1],I[t+2]);
  for(const v of extraTris)kept.push(v);
  const newI=oldCount+extraP.length/3>65535?new Uint32Array(kept):new Uint16Array(kept);
  geometry.setAttribute('position',new THREE.BufferAttribute(newP,3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(newN,3));
  if(uv){
   const oldU=uv.array as Float32Array,newU=new Float32Array(oldU.length+extraU.length);
   newU.set(oldU);newU.set(extraU,oldU.length);
   geometry.setAttribute('uv',new THREE.BufferAttribute(newU,2));
  }
  geometry.setIndex(new THREE.BufferAttribute(newI,1));
  geometry.computeBoundingSphere();geometry.computeBoundingBox();
 }

 // The authored shell is double-sided, so its winding is not consistent: the
 // 4.2–8.3 mm wall ring faces inward. An unlit FrontSide overlay drawn with
 // those triangles is culled and leaves the ring lit, so every overlay triangle
 // is re-wound against its own outward radius.
 const windOut=(position:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,a:number,b:number,c:number)=>{
  const ax=position.getX(a),ay=position.getY(a),az=position.getZ(a);
  const bx=position.getX(b),by=position.getY(b),bz=position.getZ(b);
  const cx=position.getX(c),cy=position.getY(c),cz=position.getZ(c);
  const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  const ox=(ax+bx+cx)/3,oz=(az+bz+cz)/3;
  return nx*ox+nz*oz>=0?[a,b,c]:[a,c,b];
 };
 // Clip a triangle polygon against two horizontal planes (Sutherland–Hodgman).
 // A wall's quads run from one ring to the next, so a facet that ends between
 // rings has to be cut out of them rather than selected by vertex height.
 const cutBand=(poly:number[][],yMin:number,yMax:number)=>{
  const keep=(input:number[][],plane:number,above:boolean)=>{
   const out:number[][]=[];
   for(let i=0;i<input.length;i++){
    const a=input[i],b=input[(i+1)%input.length];
    const ain=above?a[1]>=plane:a[1]<=plane,bout=above?b[1]>=plane:b[1]<=plane;
    if(ain)out.push(a);
    if(ain!==bout){
     const t=(plane-a[1])/(b[1]-a[1]);
     out.push([a[0]+(b[0]-a[0])*t,plane,a[2]+(b[2]-a[2])*t]);
    }
   }
   return out;
  };
  return keep(keep(poly,yMin,true),yMax,false);
 };

 function dressBottle(root:THREE.Object3D){
  // Only the transmissive crystal gets the rounded shoulder. The OUD family is
  // an opaque lacquer whose authored chamfer already matches the Cycles facet;
  // rounding it there caught a horizon highlight the reference does not have
  // (measured +24 R before, +29 R after), and the geometry is shared between
  // editions, so each glass model edits its own clone.
  let glassFirst:THREE.MeshPhysicalMaterial|undefined;
  root.traverse(obj=>{
   if(!(obj instanceof THREE.Mesh))return;
   const material=obj.material as THREE.MeshPhysicalMaterial;
   if(material&&'isMeshStandardMaterial' in material&&/glass/i.test(material.name||'')&&(!glassFirst||material.transmission>glassFirst.transmission))glassFirst=material;
  });
  if(glassFirst&&glassFirst.transmission>.5){
   root.traverse(obj=>{
    if(!(obj instanceof THREE.Mesh)||!/faceted/i.test(obj.name))return;
    obj.geometry=(obj.geometry as THREE.BufferGeometry).clone();
    roundShoulder(obj.geometry as THREE.BufferGeometry);
   });
  }
  // Which flacon is this? The set has clear glass, deeply tinted glass and the
  // OUD family's near-opaque lacquered body; the preview treats them differently
  // because the .blend renders them differently.
  let glass:THREE.MeshPhysicalMaterial|undefined;
  root.traverse(obj=>{
   if(!(obj instanceof THREE.Mesh))return;
   const material=obj.material as THREE.MeshPhysicalMaterial;
   if(!material||!('isMeshStandardMaterial' in material))return;
   if(/glass/i.test(material.name||'')&&(!glass||material.transmission>glass.transmission))glass=material;
  });
  const sealed=!!glass&&glass.transmission<.5;
  const wall=glass?glass.color.clone().lerp(new THREE.Color(1,1,1),.5):new THREE.Color(1,1,1);

  root.traverse(obj=>{
   if(!(obj instanceof THREE.Mesh))return;
   const material=obj.material as THREE.MeshPhysicalMaterial;
   if(!material||!('isMeshStandardMaterial' in material))return;
   const name=(material.name||'').toLowerCase();
   if(name.includes('liquid')){
    // A sealed body hides its juice in the .blend frame too, so do not paint it
    // over the lacquer. Only clear editions show a fill.
    obj.visible=!sealed;
    if(sealed)return;
    // three's screen-space transmission pass only renders OPAQUE objects into
    // the buffer the glass samples. A transmissive juice is skipped there and
    // then painted over the glass, which flattened every bottle into a milky
    // slab. Keep the juice in the opaque pass so the glass refracts it like the
    // .blend's volume; the height shader below carries the light profile the
    // source volume gets from the floor.
    const tint=material.color.clone().lerp(new THREE.Color(1,1,1),.25).multiply(wall);
    material.transmission=0;material.transparent=false;material.opacity=1;
    material.depthWrite=true;material.side=THREE.FrontSide;
    // The .blend juice is a transmissive volume lit through the glass. An
    // opaque stand-in has to sit well below the white backdrop in value or AgX
    // turns it into a sheet of paper.
    material.color.copy(tint).multiplyScalar(.70);
    // A liquid has no specular sheen of its own: the highlights you see on
    // perfume belong to the glass in front of it. Leaving the stand-in glossy
    // painted a hard white stripe across the juice and read as polished cream.
    material.roughness=.62;material.metalness=0;
    material.clearcoat=0;material.clearcoatRoughness=.07;
    material.envMapIntensity=.15;material.specularIntensity=0;
    // The .blend juice is lit from below through the white floor: dark at the
    // fill line, almost white at the heel, with the glass base cutting a dark
    // band under it. A flat opaque stand-in loses all of that, so shade it by
    // world height.
    material.onBeforeCompile=(shader)=>{
     shader.vertexShader='varying float vJuiceY;varying float vJuiceX;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvJuiceY=(modelMatrix*vec4(transformed,1.0)).y;vJuiceX=(modelMatrix*vec4(transformed,1.0)).x;',
     );
     // Tinted editions read paler in the app than in Cycles because the opaque
     // stand-in gets the glass's white sheen on top; deepen the tint toward the
     // fill, where the reference juice is most saturated, and leave the heel.
     const tinted=!!glass&&glass.color.getHex()!==0xffffff;
     const hue=tinted?[1,.53,.51]:[1,1,1];
     shader.fragmentShader='varying float vJuiceY;varying float vJuiceX;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',
      // The fill line sits at 56 mm; the glass headspace above it reads as
      // bright glass, the juice below darkens toward the fill and brightens
      // toward the lit heel, and the glass base cuts a dark band at the bottom.
      '#include <color_fragment>\n'+
      // The authored mesh carries the juice AND its headspace as one solid. An
      // opaque stand-in must not paint that headspace: cutting it at the fill
      // line leaves real clear glass above the liquid, so the backdrop and the
      // far wall show through instead of a white block.
      'if(vJuiceY>.0536)discard;\n'+
      'float juiceFill=smoothstep(.0505,.0535,vJuiceY);\n'+
      'float juiceH=smoothstep(.0125,.0500,vJuiceY);\n'+
      'float juiceLight=mix(2.3,.8,juiceH);\n'+
      'juiceLight*=mix(.7,1.,smoothstep(.0085,.0125,vJuiceY));\n'+
      // The thick heel is nearly opaque in the reference: a flat, dark band from
      // the base bevel up to ~21 mm, with a crisp upper edge where the lit juice
      // starts. Without it the lower third reads as flat cream and the flacon
      // loses the base weight that makes the glass look thick.
      'float heelBand=smoothstep(.0035,.0075,vJuiceY)*(1.-smoothstep(.0180,.0205,vJuiceY));\n'+
      `juiceLight*=1.-${tinted ? '.72' : '.83'}*heelBand;\n`+
      'juiceLight=mix(juiceLight,1.95,juiceFill);\n'+
      // A crisp meniscus line is what makes the fill read as a liquid rather
      // than a painted block.
      'juiceLight*=1.-.5*smoothstep(.0500,.0512,vJuiceY)*(1.-smoothstep(.0524,.0536,vJuiceY));\n'+
      // The thick heel cuts the light at the lower-left corner; without this
      // occlusion the whole lower body renders as an evenly lit slab and the
      // left wall averages ~15 levels over the reference.
      'float juiceEdge=mix(.65,1.,smoothstep(-.029,-.010,vJuiceX));\n'+
      'juiceLight*=mix(juiceEdge,1.,smoothstep(.020,.045,vJuiceY));\n'+
      // The left side face of the liquid is the shaded one: the key sits low
      // right, so the reference's upper-left wall reads ~25 levels darker and
      // warmer than the front face. The stand-in is one slab, so shade its
      // left face separately or the whole front stays flat.
      'float juiceSide=mix(.55,1.,smoothstep(-.029,-.006,vJuiceX));\n'+
      'juiceSide=mix(1.,juiceSide,smoothstep(.030,.050,vJuiceY));\n'+
      'juiceLight*=juiceSide;\n'+
      'vec3 juiceWarm=mix(vec3(1.),vec3(1.,.94,.80),smoothstep(.030,.050,vJuiceY)*(1.-smoothstep(-.029,-.006,vJuiceX)));\n'+
      'diffuseColor.rgb*=juiceWarm;\n'+
      `vec3 juiceHue=mix(vec3(1.),vec3(${hue.join(',')}),smoothstep(.012,.050,vJuiceY));\n`+
      'diffuseColor.rgb*=juiceHue;'+
      'diffuseColor.rgb*=juiceLight;\n'+
      // The tinted heel is greyed by the thick glass it sits behind, not just
      // darkened: pull it a fifth of the way to its own luma or the amber slab
      // reads more saturated than the reference's shadowed base.
      `diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.299,.587,.114))),${tinted ? '.2' : '0.'}*heelBand);`,
     );
    };
    material.customProgramCacheKey=()=>'juice-height';
    obj.renderOrder=1;
    material.needsUpdate=true;
   }else if(material.transmission>0){
    // Blender exports every material double-sided. On a closed glass volume
    // that draws the back faces too, so the glass transmits twice and reads as
    // frosted milk; the front surface is what the .blend's camera sees.
    material.side=THREE.FrontSide;
    if(!sealed){
     // The hollow shell has inner and outer faces in one draw call. Depth writes
     // would make whichever face happens to be indexed first occlude the rest,
     // so keep the glass out of the depth buffer and let the transmission pass
     // composite it in order.
     material.depthWrite=false;
     // Solid optical glass. Thickness is a world-space refraction offset: a
     // 10 mm path through the wall bends the juice's edges like the .blend's
     // thick shell, while a 60 mm offset sampled the backdrop far from the
     // flacon and erased every internal edge. A faint absorption gives the
     // 10 mm wall its grey weight; the .blend glass has no dispersion.
     // Keep the offset near the real 4 mm wall: a larger one fans the
     // refraction across the chamfer and smears the juice into frosted glass.
     material.thickness=.0042;material.attenuationDistance=.0125;
     // The .blend's tinted glass filters what passes through it; three only
     // carries that filter in attenuationColor, not in the authored colour.
     // Keep the clear flacons at the neutral absorption and let tinted editions
     // (Kurky's amber, the studies) carry their own hue into the transmission.
     const glassTint=glass?.color??new THREE.Color(1,1,1);
     const clearGlass=glassTint.getHex()===0xffffff;
     // Each crystal family carries its own copy of the same studio: the clear
     // flacons one white HDR softbox, the tinted ones a warm strip. The intensity
     // matches scene.environmentIntensity × envMapIntensity (1.05 × .9), so the
     // maps introduce no tone shift of their own.
     // Only the flacon carries a card: the molded glass caps are transmissive
     // meshes of their own, and a strip on the body's mirror sweep would paint
     // them pink (visible on the Aqua editions' caps). They keep the scene's
     // studio, as does every opaque part.
     if(clearGlass){material.envMap=crystalTarget;material.envMapIntensity=.84;}
     else if(/^Bottle_/.test(obj.name)){
      // .945 is the base studio's own effective weight (scene.environmentIntensity
      // × the glass's 1.05), so the map itself re-tones nothing; only the card
      // differs. The tinted flacon also refracts through a thicker path: the
      // shoulder's transmitted sample then lands in the juice instead of the
      // pale backdrop, which is where the reference's saturated band comes from
      // (measured: body centre G 158 → 144, shoulder B 151 → 164).
      material.envMap=tintStudio(glassTint);material.envMapIntensity=.945;
     }
     // The clear base meets the floor on a bright bevel. Cycles shows a crisp
     // white rim over its bottom ~1.5 mm and a near-black glass volume above it,
     // while transmission alone samples the shadowed floor and renders the whole
     // base as one grey slab. Draw the shell's bottom 6.5 mm — the 0/4/8 mm
     // rings — as an unlit overlay, the lacquer bevel's pass: a per-pixel ramp
     // fitted to the reference's row profile, clipped out of the wall quads and
     // laid over the transmissive body with polygonOffset.
     // Clear crystal absorbs almost nothing over a wall's path; the darkness a
     // real flacon has at its base comes from the shadowed floor behind it, not
     // from a coloured attenuation. The tinted editions keep their own dye.
     if(clearGlass)material.attenuationDistance=.05;
     material.attenuationColor=clearGlass?new THREE.Color(.93,.93,.90):glassTint.clone().lerp(new THREE.Color(.78,.82,.78),.5);
     material.ior=1.46;material.specularIntensity=1;
     material.roughness=0;material.dispersion=0;
     // three's transmission chunk returns (1-F) * transmitted and then REPLACES
     // the shading with it: at transmission 1 the surface's whole specular lobe
     // — the environment reflection and the area lights' highlights — is
     // discarded before it ever reaches the frame. That is why the shoulder
     // ignored scene.environment (0 levels over a full rotation) while a
     // clearcoat, which is added outside the mix, moved it. Restore the missing
     // energy: the transmitted term keeps its (1-F) weight and the specular
     // lobe is added back once, so a curved crystal reflects the studio at
     // grazing angles instead of showing the backdrop through itself.
     material.onBeforeCompile=(shader)=>{
      // three's transmission model offsets and absorbs by one fixed thickness at
      // every angle. A real wall of thickness t presents an optical path
      // t/cos(theta): thin and clear face-on, long and absorbing at grazing
      // angles, which is what draws a glass rim. And a dielectric reflects at
      // grazing incidence rather than transmitting, so the transmitted share is
      // weighted by (1 - Fresnel) and the surface has no diffuse lobe at all.
      shader.fragmentShader=shader.fragmentShader.replace('#include <transmission_fragment>',`
#ifdef USE_TRANSMISSION
 material.transmission = transmission;
 material.transmissionAlpha = 1.0;
 material.thickness = thickness;
 material.attenuationDistance = attenuationDistance;
 material.attenuationColor = attenuationColor;
 vec3 pos = vWorldPosition;
 vec3 v = normalize( cameraPosition - pos );
 vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
 float cosTheta = clamp( dot( n, v ), 0.0, 1.0 );
 float opticalPath = material.thickness / max( cosTheta, 0.22 );
 vec4 transmitted = getIBLVolumeRefraction(
  n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
  pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, opticalPath,
  material.attenuationColor, material.attenuationDistance );
 material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
 float fresnel = 0.04 + 0.96 * pow( 1.0 - cosTheta, 5.0 );
 totalDiffuse = transmitted.rgb * material.transmission * ( 1.0 - fresnel );
#endif
`);
     };
     material.customProgramCacheKey=()=>'glass-specular';

    }else{
     // The lacquered OUD body: the preview's environment is hotter than the
     // .blend's, so match the midtone in albedo and let a clearcoat carry the
     // broad facet highlight the Cycles frame has.
     // The lacquer's own studio copy filters the band's mirror direction; its
     // envMapIntensity matches the scene's .9 so the map itself is neutral.
     material.envMap=lacquerTarget;material.envMapIntensity=.9;
     // The lacquer's facets are mirrors in the Cycles frame: a sharp clearcoat
     // picks up the light floor at the right-hand facet instead of staying matte.
     material.color.multiplyScalar(.95);
     // The .blend lacquer is a blue pigment under a neutral coat: its facets
     // keep the pigment's hue in the highlight, while a pure white clearcoat
     // turns the whole side panel grey. Tint and lift the dielectric specular
     // so the right-hand facet reads like the Cycles frame's blue-grey mirror.
     // A dielectric lacquer keeps its specular at unit strength; the facet
     // mirrors Cycles shows come from the coat, not from a boosted dielectric
     // lobe. The boost blew the base bevel out to white at any camera angle.
     material.specularColor=new THREE.Color(.62,.76,1);material.specularIntensity=1.1;
     material.clearcoat=.55;material.clearcoatRoughness=.08;
    }
    material.needsUpdate=true;
   }else if(material.metalness>.5){
    // The cap is polished metal: the .blend frame gets its contrast from the
    // studio map (dark room, bright floor, front softbox). Keep the albedo as
    // authored and let the environment shape the facets. Anisotropy needs
    // tangents, and the merged library drops UVs, so turn it off.
    material.envMapIntensity=1.1;material.anisotropy=0;
    material.color.multiplyScalar(.76);
    // The champagne frames run a touch warmer than the straight glTF factor:
    // the Cycles cap's red/green sit above the app's while the collar's blue
    // sits below, so carry the difference in the metal tint.
    if(/champagne_gold/.test(name))material.color.multiply(new THREE.Color(1.07,1.02,.94));
    // The .blend's champagne/polished caps are mirror-finished: at the glTF
    // roughness the studio map blurs into a flat beige face. Satin silver keeps
    // its authored roughness.
    if(/champagne_gold|polished_silver/.test(name))material.roughness=.055;
    // The fixed collar is a separate mesh that shares the cap's material. The
    // measured neck band is that metal (+10…13 B, and +11 across the board on
    // the silver flacon): in the .blend the collar sits in the cap's shadow,
    // while these area lights cast none. Give the collar its own slightly
    // darker, warmer tint — a metal albedo choice — and leave the cap's
    // matched highlight alone.
    if(/collar/i.test(obj.name)){
     const collar=material.clone();
     collar.color.multiply(new THREE.Color(.96,.96,.93));
     // Its copy of the cap-finish studio carries the warm filter where the
     // collar mirrors the band behind the camera; the cap keeps the base map.
     collar.envMap=collarTarget;collar.envMapIntensity=.9;
     obj.material=collar;
    }
    material.needsUpdate=true;
   }
  });
  // The floor shadow belongs to the body: the contact patch follows the widest
  // `Bottle_` mesh (the shell that meets the floor), its opacity says how much
  // floor light the body blocks — clear glass passes it, the lacquers do not —
  // and its tint colours the cast the way the .blend's floor picks up the
  // flacon. The OUD's blue and Kurky's amber are the same rule.
  const bodyTint=new THREE.Color(1,1,1);const body:{mode:'clear'|'tinted'|'opaque'}={mode:'clear'};let bodyVolume=0;
  let bodyShell:THREE.Mesh|undefined;
  const bodyHalf=new THREE.Vector2(.029,.029);
  root.traverse(obj=>{
   if(!(obj instanceof THREE.Mesh)||!/^Bottle_/i.test(obj.name))return;
   const material=obj.material as THREE.MeshPhysicalMaterial;
   if(!material||!('isMeshStandardMaterial' in material))return;
   if(/liquid/i.test(material.name||''))return;
   const geometry=obj.geometry as THREE.BufferGeometry;geometry.computeBoundingBox();
   const size=geometry.boundingBox!.getSize(new THREE.Vector3());
   const volume=size.x*size.y*size.z;
   if(volume<=bodyVolume)return;
   bodyVolume=volume;
   bodyShell=obj;
   bodyHalf.set(size.x/2,size.z/2);
   bodyTint.copy(material.color);
   body.mode=material.transmission>.5?(bodyTint.getHex()===0xffffff?'clear':'tinted'):'opaque';
  });
  const bodyMode=body.mode;
  // A tinted shadow over-saturates the floor if it uses the glass colour raw, so
  // pull it a third of the way to white; the clear flacons keep it neutral.
  // Clear glass is a lens over the floor: its contact patch is small and mild.
  // The lacquers block the key outright, so theirs is the same footprint at a
  // far darker value rather than a wider spread — a wide blob would reach the
  // frame corner and break the no-card backdrop.
  const peak=Math.max(bodyTint.r,bodyTint.g,bodyTint.b,.0001);
  const shadowTint=bodyTint.clone().multiplyScalar(1/peak).lerp(new THREE.Color(1,1,1),bodyMode==='tinted'?.1:0);
  // An amber shadow over a warm floor lifts red faster than the glass ratio
  // does: the Cycles floor under Kurky is 190/159/136 against 202/184/171 of
  // bare floor, a 6/25/35 drop, while the glass cell is 1/.53/.51.
  if(bodyMode==='tinted')shadowTint.r*=1.25;
  // One floor for every edition: the footprint comes from the body's own
  // bounds, and the three families differ only in how much floor light the
  // body passes — clear glass is a lens, the lacquers block the key outright.
  // From here on no base is painted; the foot shades itself against this floor.
  floorUniforms.uHalf.value.copy(bodyHalf);
  floorUniforms.uBlock.value=bodyMode==='opaque'?.08:bodyMode==='tinted'?.26:.22;
  floorUniforms.uCast.value=bodyMode==='opaque'?.72:bodyMode==='tinted'?.80:.95;
  // A real shadow is the floor's own light removed, not the glass colour
  // painted on it, so keep only a trace of the body's hue.
  floorUniforms.uCastOffset.value.set(-bodyHalf.x*.12,-bodyHalf.y*.07);
  floorUniforms.uTint.value.copy(shadowTint).lerp(new THREE.Color(1,1,1),.45);
  // A flacon is hollow: looking through the front wall you also see the far
  // wall, and those internal reflections are most of what makes crystal read as
  // crystal. A single transmissive interface cannot produce them, so draw the
  // inner surface as an opaque back-face shell — the glass then samples it from
  // the transmission buffer at the depth it really sits at, and the juice
  // occludes it wherever the liquid is in front.
  if(bodyShell&&bodyMode!=='opaque'){
   const inner=bodyShell.clone();
   inner.name='InnerWall';
   const innerMat=new THREE.MeshPhysicalMaterial({
    color:bodyMode==='tinted'?bodyTint.clone().lerp(new THREE.Color(1,1,1),.55):new THREE.Color(.88,.90,.92),
    roughness:.05,metalness:0,envMap:crystalTarget,envMapIntensity:1.15,
    clearcoat:1,clearcoatRoughness:.04,side:THREE.BackSide,
   });
   // A closed shell's back faces include the inside of the *front* wall, which
   // is 4 mm behind the outer surface: drawing that one turns the whole body
   // opaque. Keep only the half beyond the body's mid-depth, so what survives is
   // the far wall the camera actually looks through the glass at.
   const geometry=bodyShell.geometry as THREE.BufferGeometry;
   geometry.computeBoundingBox();
   const center=geometry.boundingBox!.getCenter(new THREE.Vector3());
   innerMat.onBeforeCompile=(shader)=>{
    shader.uniforms.uInnerCenter={value:center};
    shader.vertexShader='varying float vCutDepth;varying float vInnerY;\nuniform vec3 uInnerCenter;\n'+shader.vertexShader.replace(
     '#include <begin_vertex>',
     '#include <begin_vertex>\nvCutDepth=-(modelViewMatrix*vec4(uInnerCenter,1.0)).z;\nvInnerY=(modelMatrix*vec4(transformed,1.0)).y;',
    );
    shader.fragmentShader='varying float vCutDepth;varying float vInnerY;\n'+shader.fragmentShader.replace(
     '#include <color_fragment>',
     // The base is solid glass, not a cavity: the far wall has to give way to
     // the floor there. A hard cut leaves a bright seam across the foot, so fade
     // it instead — dark toward the base bevel, full strength by 34 mm — and
     // discard only below 4 mm, where the thick foot hides it anyway.
     '#include <color_fragment>\nif(vViewPosition.z<vCutDepth||vInnerY<0.004)discard;',
    );
    shader.fragmentShader=shader.fragmentShader.replace(
     '#include <opaque_fragment>',
     'outgoingLight*=mix(.30,1.,smoothstep(.004,.034,vInnerY));\n#include <opaque_fragment>',
    );
   };
   inner.material=innerMat;
   bodyShell.parent?.add(inner);
  }
 }

 const loaded=(gltf:{scene:THREE.Group})=>{
  const legacyLook=!window.MODEL_URL&&!window.MODEL_SCENE_MAP?.[window.MODEL_KEY??'']&&(!window.MODEL_KEY||window.MODEL_KEY==='fabulous');
  if(!legacyLook)installStudio(gltf.scene);
  if(/catalogue/.test(location.hash))catalogueFraming();
  scene.add(gltf.scene);
  scene.updateMatrixWorld(true);
  gltf.scene.traverse(obj=>{
   const name=obj.name.toLowerCase();
   if(!cap&&name.startsWith('cap'))cap=obj;
   if(!actuator&&name.startsWith('actuator'))actuator=obj;
   if(!nozzle&&(name.startsWith('nozzle_emitter')||name.startsWith('nozzle emitter')))nozzle=obj;
   if(legacyLook&&obj instanceof THREE.Mesh){
    const material=obj.material as THREE.Material;
    const matName=material.name.toLowerCase();
    // The modelled brand lettering is packaging artwork. Keep the blank ivory
    // label plate, drop the printed wordmark and every photographic path.
    if(matName.includes('ink')){obj.visible=false;return;}
    if(name.startsWith('bottle')||name.startsWith('cap')){
     obj.material=lacquer;
     if(!obj.geometry.attributes.uv){const position=obj.geometry.attributes.position;const uv=new Float32Array(position.count*2);for(let i=0;i<position.count;i++){uv[i*2]=position.getX(i)*12;uv[i*2+1]=position.getZ(i)*12+position.getY(i)*4;}obj.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
    }else if(matName.includes('paper')||matName.includes('label')&& !matName.includes('ink'))obj.material=paper;
    else if(matName.includes('polymer')&&!name.includes('insert'))obj.material=polymer;
   }
  });
  if(!legacyLook)dressBottle(gltf.scene);
  if(!cap||!actuator||!nozzle){send('error');return;}
  (window as unknown as {__bottle:unknown}).__bottle={renderer,scene,camera,model:gltf.scene,get frames(){return frameCount;},get view(){return view;},paint(){renderer.render(scene,view);frameCount++;}};
  capRest=cap.position.clone();capRotation=cap.quaternion.clone();buttonRest=actuator.position.y;
  request();send('ready');
 };
 const loader=new GLTFLoader();
 const base64=window.MODEL_KEY?window.MODEL_BASE64_MAP?.[window.MODEL_KEY]:window.MODEL_BASE64;
 const sceneName=window.MODEL_SCENE_MAP?.[window.MODEL_KEY??''];
 const parsed=(gltf:{scene:THREE.Group;scenes:THREE.Group[]})=>{
  // The MFK library packs one scene per edition so all 36 share geometry;
  // three caches geometry by mesh index, so this costs one copy of the meshes.
  const chosen=sceneName?gltf.scenes.find(entry=>entry.name===sceneName):gltf.scene;
  if(!chosen){send('error');return;}
  loaded({scene:chosen});
 };
 if(window.MODEL_URL?.startsWith('https://'))loader.load(window.MODEL_URL,loaded,undefined,()=>send('error'));
 else if(window.MODEL_LIBRARY&&sceneName){const bytes=Uint8Array.from(atob(window.MODEL_LIBRARY),c=>c.charCodeAt(0));loader.parse(bytes.buffer,'',parsed,()=>send('error'));}
 else if(base64){const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));loader.parse(bytes.buffer,'',loaded,()=>send('error'));}
 else send('error');
}catch{send('error');}
