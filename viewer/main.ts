import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
declare global{interface Window{MODEL_BASE64:string;MODEL_URL?:string;LABEL_IMAGE?:string;REDUCED:boolean;ReactNativeWebView?:{postMessage:(m:string)=>void}}}
const send=(type:string)=>{const msg=JSON.stringify({type});window.ReactNativeWebView?.postMessage(msg);window.parent?.postMessage(msg,'*');};
try{
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);
 renderer.setClearColor(0xffffff,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
 document.body.appendChild(renderer.domElement);
 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(31,innerWidth/innerHeight,.001,5);
 camera.position.set(.065,.089,.37);
 const controls=new OrbitControls(camera,renderer.domElement);
 controls.target.set(0,.079,0);controls.enablePan=false;controls.minDistance=.19;controls.maxDistance=.55;
 controls.minPolarAngle=.15;controls.maxPolarAngle=Math.PI-.15;controls.enableDamping=false;
 controls.update();controls.saveState();

 // A photographed-product lighting arrangement: broad reflected softboxes,
 // dark flags, restrained fill. No external HDR or CDN dependency.
 const studio=new THREE.Scene();studio.background=new THREE.Color(.26,.27,.29);
 const panel=(position:number[],scale:number[],strength:number,color=0xffffff)=>{
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
  (mesh.material as THREE.MeshBasicMaterial).color.multiplyScalar(strength);
  mesh.position.fromArray(position);mesh.scale.fromArray(scale);mesh.lookAt(0,0,0);studio.add(mesh);
 };
 panel([-3,1.8,3],[1.4,5,1],4.5);panel([3.5,1,1.5],[1,4.5,1],2.4);
 panel([0,5,0],[4,3,1],2.2);panel([0,.6,5],[2.8,4,1],.65);
 panel([1,.5,3],[.45,4,1],.035,0x101013);
 const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(studio,.045).texture;
 scene.environmentIntensity=.95;pmrem.dispose();
 const fill=new THREE.DirectionalLight(0xffffff,.45);fill.position.set(-.2,.3,.3);scene.add(fill);

 const grainBytes=new Uint8Array(128*128*4);
 let seed=3107;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<128*128;i++){const v=185+Math.floor(random()*70);grainBytes.set([v,v,v,255],i*4);}
 const grain=new THREE.DataTexture(grainBytes,128,128,THREE.RGBAFormat);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(9,12);grain.needsUpdate=true;
 const lacquer=new THREE.MeshPhysicalMaterial({color:0x111112,roughness:.39,metalness:0,clearcoat:.12,clearcoatRoughness:.34,bumpMap:grain,bumpScale:.0000025,roughnessMap:grain});
 if(!window.MODEL_URL&&window.LABEL_IMAGE){
  const referencePhoto=new THREE.TextureLoader().load(window.LABEL_IMAGE,()=>request());referencePhoto.colorSpace=THREE.SRGBColorSpace;referencePhoto.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  lacquer.onBeforeCompile=shader=>{
   shader.uniforms.referencePhoto={value:referencePhoto};
   shader.vertexShader='attribute vec2 referenceUV;attribute float referenceFacing;varying vec2 vReferenceUV;varying float vReferenceFacing;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvReferenceUV=referenceUV;vReferenceFacing=referenceFacing;');
   shader.fragmentShader='uniform sampler2D referencePhoto;varying vec2 vReferenceUV;varying float vReferenceFacing;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec3 captured=texture2D(referencePhoto,vReferenceUV).rgb;float surface=1.-smoothstep(.22,.34,max(max(captured.r,captured.g),captured.b));float printedLabel=step(.19,vReferenceUV.x)*step(vReferenceUV.x,.82)*step(.30,vReferenceUV.y)*step(vReferenceUV.y,.625);diffuseColor.rgb=mix(diffuseColor.rgb,captured,clamp(vReferenceFacing,0.,1.)*surface*(1.-printedLabel)*.86);');
  };
  lacquer.customProgramCacheKey=()=> 'fabulous-reference-lacquer-v2';
 }
 const polymer=new THREE.MeshPhysicalMaterial({color:0x171719,roughness:.4,clearcoat:.08,clearcoatRoughness:.45});
 const paper=new THREE.MeshStandardMaterial({color:0xf4f3f0,roughness:.92});
 const print=new THREE.MeshStandardMaterial({color:0x070708,roughness:.98});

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
 const loaded=(gltf:{scene:THREE.Group})=>{
  scene.add(gltf.scene);
  let labelPosition:THREE.Vector3|undefined;
  scene.updateMatrixWorld(true);
  gltf.scene.traverse(obj=>{
   const name=obj.name.toLowerCase();
   if(name.startsWith('cap')){cap=obj;}
   if(name.startsWith('actuator'))actuator=obj;
   if(name.startsWith('nozzle_emitter')||name.startsWith('nozzle emitter'))nozzle=obj;
   if(obj instanceof THREE.Mesh){
    const material=obj.material as THREE.Material;
    const matName=material.name.toLowerCase();
    if(!window.MODEL_URL&&window.LABEL_IMAGE&&!name.includes('nozzle')&&(matName.includes('label')||matName.includes('ink'))){
     if(!matName.includes('ink'))labelPosition=obj.getWorldPosition(new THREE.Vector3());
     obj.visible=false;
    }else if(name.startsWith('bottle')||name.startsWith('cap')){
     obj.material=lacquer;
     if(!window.MODEL_URL&&window.LABEL_IMAGE){
      const position=obj.geometry.attributes.position,normal=obj.geometry.attributes.normal;
      const referenceUV=new Float32Array(position.count*2),facing=new Float32Array(position.count);
      const p=new THREE.Vector3(),n=new THREE.Vector3(),matrix=new THREE.Matrix3().getNormalMatrix(obj.matrixWorld);
      for(let i=0;i<position.count;i++){
       p.fromBufferAttribute(position,i).applyMatrix4(obj.matrixWorld);n.fromBufferAttribute(normal,i).applyMatrix3(matrix).normalize();
       referenceUV[i*2]=p.x/.073*.992+.5;referenceUV[i*2+1]=p.y/.145*.948+.047;
       facing[i]=Math.max(0,(n.z-.35)/.65);
      }
      obj.geometry.setAttribute('referenceUV',new THREE.BufferAttribute(referenceUV,2));obj.geometry.setAttribute('referenceFacing',new THREE.BufferAttribute(facing,1));
     }
     if(!obj.geometry.attributes.uv){const position=obj.geometry.attributes.position;const uv=new Float32Array(position.count*2);for(let i=0;i<position.count;i++){uv[i*2]=position.getX(i)*12;uv[i*2+1]=position.getZ(i)*12+position.getY(i)*4;}obj.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
    }else if(matName.includes('paper')||matName.includes('label')&& !matName.includes('ink'))obj.material=paper;
    else if(matName.includes('ink'))obj.material=print;
    else if(matName.includes('polymer')&&!name.includes('insert'))obj.material=polymer;
   }
  });
  if(labelPosition&&window.LABEL_IMAGE){
   // UV crop of the supplied reference preserves the actual printed typography.
   // The source photograph itself is retained unchanged.
   const labelMap=new THREE.TextureLoader().load(window.LABEL_IMAGE,request);
   labelMap.colorSpace=THREE.SRGBColorSpace;labelMap.repeat.set(.602,.299);labelMap.offset.set(.204,.313);labelMap.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
   const label=new THREE.Mesh(new THREE.PlaneGeometry(.04449,.04464),new THREE.MeshStandardMaterial({map:labelMap,roughness:.9,metalness:0}));
   label.position.copy(labelPosition);label.position.z+=.00014;scene.add(label);
  }
  if(!cap||!actuator||!nozzle){send('error');return;}
  capRest=cap.position.clone();capRotation=cap.quaternion.clone();buttonRest=actuator.position.y;
  request();send('ready');
 };
 const loader=new GLTFLoader();
 if(window.MODEL_URL?.startsWith('https://'))loader.load(window.MODEL_URL,loaded,undefined,()=>send('error'));
 else{const bytes=Uint8Array.from(atob(window.MODEL_BASE64),c=>c.charCodeAt(0));loader.parse(bytes.buffer,'',loaded,()=>send('error'));}
}catch{send('error');}
