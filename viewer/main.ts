import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
declare global{interface Window{MODEL_BASE64?:string;MODEL_BASE64_MAP?:Record<string,string>;MODEL_KEY?:string;MODEL_URL?:string;REDUCED:boolean;ReactNativeWebView?:{postMessage:(m:string)=>void}}}
const send=(type:string)=>{const msg=JSON.stringify({type});window.ReactNativeWebView?.postMessage(msg);window.parent?.postMessage(msg,'*');};
try{
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);
 renderer.setClearColor(0xffffff,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
 // Blender 5 renders with the AgX view transform; match it rather than ACES.
 renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1;
 renderer.transmissionResolutionScale=.55;
 document.body.appendChild(renderer.domElement);
 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(31,innerWidth/innerHeight,.001,5);
 camera.position.set(.065,.089,.37);
 const controls=new OrbitControls(camera,renderer.domElement);
 controls.target.set(0,.079,0);controls.enablePan=false;controls.minDistance=.19;controls.maxDistance=.55;
 controls.minPolarAngle=.15;controls.maxPolarAngle=Math.PI-.15;controls.enableDamping=false;
 controls.update();controls.saveState();

 // Studio rig rebuilt from the .blend: three disk area lights around a 95 mm
 // flacon, a dim grey world (strength 0.15) and a white sweep. Areas become
 // emissive panels baked into an environment map, which is how a rasteriser
 // approximates Cycles' soft area-light reflections.
 const studio=new THREE.Scene();studio.background=new THREE.Color(.07,.07,.075);
 const panel=(position:number[],scale:number[],strength:number,color=0xffffff)=>{
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
  (mesh.material as THREE.MeshBasicMaterial).color.multiplyScalar(strength);
  mesh.position.fromArray(position);mesh.scale.fromArray(scale);mesh.lookAt(0,.05,0);studio.add(mesh);
 };
 panel([-.48,-.32,.72],[.34,.62,1],11);
 panel([.48,.24,.64],[.3,.56,1],9);
 panel([0,.48,.56],[.36,.56,1],6);
 panel([0,-.05,1.1],[1.2,1,1],.7);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(3,3),new THREE.MeshBasicMaterial({color:0x8a8a8a}));
 ground.rotation.x=-Math.PI/2;ground.position.y=-.0005;studio.add(ground);
 const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(studio,.012).texture;
 scene.environmentIntensity=.9;pmrem.dispose();
 // The .blend lights the bottle with three DISK area lights. RectAreaLights
 // recreate their soft, shaped highlights on metal and glass edges.
 RectAreaLightUniformsLib.init();
 const areaLight=(position:number[],size:number,energy:number)=>{
  const light=new THREE.RectAreaLight(0xffffff,energy*12,size,size);
  light.position.fromArray(position);light.lookAt(0,.05,0);scene.add(light);
 };
 areaLight([-.12,-.08,.18],.12,3);
 areaLight([.12,.06,.16],.1,2.2);
 areaLight([0,.12,.14],.12,1.4);

 // --- studio backdrop, used only by the glass catalogue models -------------
 const gradientTexture=(stops:[number,string][],width=8,height=256)=>{
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d')!;const gradient=context.createLinearGradient(0,0,0,height);
  for(const [offset,color] of stops)gradient.addColorStop(offset,color);
  context.fillStyle=gradient;context.fillRect(0,0,width,height);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
 };
 const studioBackground=gradientTexture([[0,'#8c8d8f'],[.46,'#bfc0c1'],[.62,'#e6e5e3'],[.72,'#f1f0ee'],[1,'#f1f0ee']]);
 const floorTexture=(()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const context=canvas.getContext('2d')!;
  const gradient=context.createRadialGradient(128,150,10,128,150,180);
  gradient.addColorStop(0,'#fbfaf8');gradient.addColorStop(.55,'#f1f0ee');gradient.addColorStop(1,'#dcdbd9');
  context.fillStyle=gradient;context.fillRect(0,0,256,256);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
 })();
 const studioFloor=new THREE.Mesh(new THREE.PlaneGeometry(5,5),new THREE.MeshBasicMaterial({map:floorTexture,toneMapped:false}));
 studioFloor.rotation.x=-Math.PI/2;studioFloor.position.y=-.0002;studioFloor.visible=false;scene.add(studioFloor);
 // A real cyclorama: the sweep and the backdrop meet at the horizon with no seam.
 const sweep=new THREE.Mesh(new THREE.SphereGeometry(3,32,20),new THREE.MeshBasicMaterial({map:studioBackground,side:THREE.BackSide,toneMapped:false}));
 sweep.visible=false;scene.add(sweep);
 const softShadow=(()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const context=canvas.getContext('2d')!;
  const gradient=context.createRadialGradient(256,256,6,256,256,250);
  gradient.addColorStop(0,'rgba(52,50,50,.42)');gradient.addColorStop(.28,'rgba(52,50,50,.22)');
  gradient.addColorStop(.62,'rgba(52,50,50,.07)');gradient.addColorStop(1,'rgba(52,50,50,0)');
  context.fillStyle=gradient;context.fillRect(0,0,512,512);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.19,.13),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
  mesh.rotation.x=-Math.PI/2;mesh.position.y=.0002;mesh.visible=false;scene.add(mesh);return mesh;
 })();

 const grainBytes=new Uint8Array(128*128*4);
 let seed=3107;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<128*128;i++){const v=185+Math.floor(random()*70);grainBytes.set([v,v,v,255],i*4);}
 const grain=new THREE.DataTexture(grainBytes,128,128,THREE.RGBAFormat);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(9,12);grain.needsUpdate=true;
 const lacquer=new THREE.MeshPhysicalMaterial({color:0x111112,roughness:.39,metalness:0,clearcoat:.12,clearcoatRoughness:.34,bumpMap:grain,bumpScale:.0000025,roughnessMap:grain});
 const polymer=new THREE.MeshPhysicalMaterial({color:0x171719,roughness:.4,clearcoat:.08,clearcoatRoughness:.45});
 const paper=new THREE.MeshStandardMaterial({color:0xf4f3f0,roughness:.92});

 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=256;
 const shadowContext=shadowCanvas.getContext('2d')!;const shadowGradient=shadowContext.createRadialGradient(128,128,0,128,128,125);
 shadowGradient.addColorStop(0,'rgba(42,39,49,.34)');shadowGradient.addColorStop(.3,'rgba(42,39,49,.18)');shadowGradient.addColorStop(.7,'rgba(42,39,49,.045)');shadowGradient.addColorStop(1,'rgba(42,39,49,0)');
 shadowContext.fillStyle=shadowGradient;shadowContext.fillRect(0,0,256,256);
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.115,.065),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.0001;scene.add(shadow);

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
  renderer.render(scene,camera);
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
 window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);mistMaterial.uniforms.pixelScale.value=innerHeight*renderer.getPixelRatio()/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));request();});
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();send('error');});

 // Glass catalogue models render against a real sweep: three's transmission
 // pass samples opaque geometry and the scene background, so a transparent
 // canvas would make the glass read as flat white.
 function installStudio(){
  studioFloor.visible=true;softShadow.visible=true;shadow.visible=false;
  sweep.visible=true;
  camera.fov=30;camera.position.set(.048,.072,.335);camera.updateProjectionMatrix();
  controls.target.set(0,.047,0);controls.minDistance=.18;controls.maxDistance=.5;
  controls.minPolarAngle=.5;controls.maxPolarAngle=Math.PI/2-.02;
  controls.update();controls.saveState();
 }

 function dressBottle(root:THREE.Object3D){
  root.traverse(obj=>{
   if(!(obj instanceof THREE.Mesh))return;
   const material=obj.material as THREE.MeshPhysicalMaterial;
   if(!material||!('isMeshStandardMaterial' in material))return;
   const name=(material.name||'').toLowerCase();
   if(material.transmission>0){
    if(name.includes('liquid')){
     // Three only refracts opaque geometry through glass, so the juice stays
     // an opaque pale volume: at this scale it is what the Cycles frame shows.
     material.transmission=1;material.thickness=.012;material.ior=1.36;
     material.attenuationColor=new THREE.Color(1,.93,.72);material.attenuationDistance=.05;
     material.roughness=.02;material.envMapIntensity=.7;
    }else{
     // ~12 mm optical cavity behind the 3 mm wall: enough refraction that the
     // shoulder, fill line and back wall bend like the .blend render.
     material.thickness=.012;material.attenuationDistance=.55;
     material.attenuationColor=new THREE.Color(1,1,1);
     material.ior=1.5;material.envMapIntensity=1.3;material.specularIntensity=1;
    }
    material.needsUpdate=true;
   }else if(material.metalness>.5)material.envMapIntensity=.7;
  });
 }

 const loaded=(gltf:{scene:THREE.Group})=>{
  const legacyLook=!window.MODEL_URL&&(!window.MODEL_KEY||window.MODEL_KEY==='fabulous');
  if(!legacyLook)installStudio();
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
  (window as unknown as {__bottle:unknown}).__bottle={renderer,scene,camera,model:gltf.scene};
  capRest=cap.position.clone();capRotation=cap.quaternion.clone();buttonRest=actuator.position.y;
  request();send('ready');
 };
 const loader=new GLTFLoader();
 const base64=window.MODEL_KEY?window.MODEL_BASE64_MAP?.[window.MODEL_KEY]:window.MODEL_BASE64;
 if(window.MODEL_URL?.startsWith('https://'))loader.load(window.MODEL_URL,loaded,undefined,()=>send('error'));
 else if(base64){const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));loader.parse(bytes.buffer,'',loaded,()=>send('error'));}
 else send('error');
}catch{send('error');}
