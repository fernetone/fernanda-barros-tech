import * as THREE from './vendor/three/engine-20261215.min.js';
const { SVGLoader, RoomEnvironment } = THREE;

const TAU=Math.PI*2;
const clamp=THREE.MathUtils.clamp;
const mix=THREE.MathUtils.lerp;
const damp=(current,target,rate,dt)=>mix(current,target,1-Math.exp(-rate*dt));
const modulo=(value,size)=>(value%size+size)%size;

// Measured from the live reference at 1366×768 and 390×844. All meshes,
// interaction code and logo geometry below belong to this implementation.
export async function createGallery({canvas,projects,onProject,onHover,onFailure}) {
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'default'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.NoToneMapping;
  const world=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,300);
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(-10,-10);
  const clock=new THREE.Clock();
  const home=new THREE.Group(),works=new THREE.Group(),logo=new THREE.Group();
  world.add(home,works,logo);
  let view='inicio',layout='rings',filter='all',paused=false,overlay=false,alive=true;
  let settings,grid,homeGeometry,worksGeometry,homeRows=[],homePanels=[],workPanels=[];
  let rotation=0,morph=0,vertical=0,verticalTarget=0,velocity=0,worksOffset=0,worksTarget=0,motionTime=0;
  let hovered=null,pointerInside=false,drag=null,scroll=0,start=performance.now(),lastHover='';
  let focus=null,focusOpacity=1,logoEntrance=0,frame=0;
  let workMetrics={},institutionalSlot=null;
  let settleUntil=0,lastPick=-Infinity,lastFrame=0,slowFrames=0,fastFrames=0,frameSamples=0,frameTotal=0,qualityScale=1,renderedFrames=0;
  const coarsePointer=matchMedia('(pointer:coarse)'),motionPreference=matchMedia('(prefers-reduced-motion:reduce)');
  const schedule=()=>{if(alive&&!frame&&!document.hidden)frame=requestAnimationFrame(animate);};
  const invalidate=()=>{settleUntil=performance.now()+1100;schedule();};
  const resetQualitySamples=()=>{lastFrame=0;slowFrames=fastFrames=frameSamples=frameTotal=0;};
  const onVisibility=()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;resetQualitySamples();}else invalidate();};
  document.addEventListener('visibilitychange',onVisibility);
  const textures=new Map(),materials=new Set();
  const coarse=()=>coarsePointer.matches;
  const reduce=()=>motionPreference.matches;
  const isGallery=()=>view==='inicio'||view==='projetos';
  // Keep a readable canvas even on standard-density displays. High-DPI devices
  // retain a moderate cap, and sustained slow frames can reduce it by just 10%.
  const basePixelRatio=()=>isGallery()?Math.max(1.25,Math.min(devicePixelRatio||1,coarse()?1.75:2)):Math.min(devicePixelRatio||1,coarse()?1.5:2);
  const applyPixelRatio=()=>{const ratio=basePixelRatio()*qualityScale;if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);};
  const notifyHover=project=>{const id=project?.id||'';if(id!==lastHover){lastHover=id;onHover(project);}};

  const backgroundMaterial=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{base:{value:new THREE.Color(0x153c3b)}},
    vertexShader:'varying vec3 worldPosition;void main(){vec4 p=modelMatrix*vec4(position,1.0);worldPosition=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:'uniform vec3 base;varying vec3 worldPosition;void main(){vec3 d=normalize(worldPosition-cameraPosition);float side=smoothstep(.18,.95,abs(d.x));vec3 color=mix(base*(1.0+(1.0-side)*.06),base*.62,side);gl_FragColor=vec4(pow(max(color,0.0),vec3(1.0/2.2)),1.0);}'
  });
  const background=new THREE.Mesh(new THREE.SphereGeometry(140,28,20),backgroundMaterial);background.renderOrder=-100;world.add(background);

  const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();
  const softbox=new THREE.Mesh(new THREE.PlaneGeometry(9,7),new THREE.MeshBasicMaterial({color:0xffffff}));
  softbox.position.set(0,3,10);softbox.lookAt(0,0,0);room.add(softbox);
  const sidebox=new THREE.Mesh(new THREE.PlaneGeometry(10,14),new THREE.MeshBasicMaterial({color:0xffffff}));
  sidebox.position.set(-9,4,3);sidebox.lookAt(0,0,0);room.add(sidebox);
  const environment=pmrem.fromScene(room,.04);world.environment=environment.texture;room.dispose();pmrem.dispose();
  for(const [color,intensity,position] of [[0xaacbff,2,[-5,4,6]],[0xffc18a,1.3,[6,1,-4]],[0xffffff,1.1,[0,6,3]]]){
    const light=new THREE.DirectionalLight(color,intensity);light.position.set(...position);world.add(light);
  }
  world.add(new THREE.AmbientLight(0xffffff,.2));
  const chrome=new THREE.MeshPhysicalMaterial({color:0x98a3b8,metalness:1,roughness:.042,envMapIntensity:2.35,clearcoat:.95,clearcoatRoughness:.022,ior:2.333,reflectivity:1,side:THREE.DoubleSide,transparent:true});
  const response=await fetch('fernanda-barros-monograma.svg');if(!response.ok)throw Error('Não foi possível carregar a marca.');
  const svg=new SVGLoader().parse(await response.text());
  const shapeGroup=new THREE.Group();shapeGroup.scale.y=-1;logo.add(shapeGroup);
  for(const path of svg.paths){for(const shape of SVGLoader.createShapes(path)){
    const geometry=new THREE.ExtrudeGeometry(shape,{depth:22,steps:1,bevelEnabled:true,bevelSegments:5,bevelThickness:4,bevelSize:4,curveSegments:24});
    shapeGroup.add(new THREE.Mesh(geometry,chrome));
  }}
  const bounds=new THREE.Box3().setFromObject(shapeGroup),size=bounds.getSize(new THREE.Vector3());
  shapeGroup.position.sub(bounds.getCenter(new THREE.Vector3()));
  const logoExtent=Math.max(size.x,size.y,size.z);logo.rotation.z=-.2;

  const textureLoader=new THREE.TextureLoader();
  await Promise.all(projects.map(async project=>{
    const texture=await textureLoader.loadAsync(project.cover);texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
    textures.set(project.id,texture); // Upload on first actual draw, rather than blocking initialization.
  }));

  function disposePanels(group,geometry){
    for(const row of group.children){if(row.isMesh){materials.delete(row.material);row.material.dispose();}else row.traverse(child=>{if(child.isMesh){materials.delete(child.material);child.material.dispose();}});}
    group.clear();geometry?.dispose();
  }
  function panel(project,geometry,doubleSided=false){
    const material=new THREE.MeshBasicMaterial({map:textures.get(project.id),side:doubleSided?THREE.DoubleSide:THREE.FrontSide,transparent:true,opacity:0});materials.add(material);
    if(doubleSided){
      material.forceSinglePass=true;
      material.userData.wave={time:{value:0},bendX:{value:0},bendY:{value:0},phase:{value:materials.size*.71}};
      material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,material.userData.wave);
        // Keep the covers legible on both sides of the orbit.
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment.replaceAll('vMapUv','(gl_FrontFacing ? vMapUv : vec2(1.0-vMapUv.x,vMapUv.y))'));
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float time;uniform float bendX;uniform float bendY;uniform float phase;');
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','vec3 transformed=vec3(position);float x=(uv.x-.5)*2.;float y=(uv.y-.5)*2.;transformed.z-=(1.-x*x)*bendX+(1.-y*y)*bendY;transformed.z+=sin(uv.y*6.283+time*.55+phase)*sin(uv.x*3.14+time*.35+phase*1.3)*.016;');
      };
      material.customProgramCacheKey=()=> 'orbital-wave-home-v2';
    }
    const mesh=new THREE.Mesh(geometry,material);mesh.userData.project=project;mesh.userData.scale=1;return mesh;
  }
  function responsiveSettings(){
    const w=innerWidth,h=innerHeight;
    if(w<768&&w>h)return {fov:50,z:13,radius:7.8,width:1.54,height:2.09,spacing:7,model:6.5};
    if(w<500)return {fov:70,z:7.5,radius:4.5,width:1.1,height:1.54,spacing:5.5,model:3.5};
    if(w<768)return {fov:70,z:9.5,radius:4.6,width:1.1,height:1.54,spacing:3.8,model:4};
    if(w<1024&&h>w)return {fov:65,z:9,radius:5.5,width:1.1,height:1.54,spacing:6.5,model:4.5};
    if(w<1024)return {fov:60,z:11,radius:6.5,width:1.32,height:1.76,spacing:4,model:4.5};
    return {fov:50,z:13,radius:7.8,width:1.54,height:2.09,spacing:7,model:6.5};
  }
  function buildGrid(){
    if(grid){world.remove(grid);grid.geometry.dispose();grid.material.dispose();}
    const portrait=innerHeight>innerWidth,radius=view==='projetos'&&!portrait?34:30;
    const half=portrait?Math.max(30,22*Math.min(innerHeight/innerWidth,2.2)):22;
    const divisions=portrait?22:16,points=[];
    for(let i=0;i<80;i++){const a=i/80*TAU,x=Math.cos(a)*radius,z=Math.sin(a)*radius;points.push(x,-half,z,x,half,z);}
    for(let row=0;row<=divisions;row++){
      const y=-half+row/divisions*half*2;
      for(let i=0;i<200;i++){const a=i/200*TAU,b=(i+1)/200*TAU;points.push(Math.cos(a)*radius,y,Math.sin(a)*radius,Math.cos(b)*radius,y,Math.sin(b)*radius);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    grid=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xc5d1c2,transparent:true,opacity:.045,depthWrite:false}));grid.renderOrder=-10;world.add(grid);
  }
  function buildHome(){
    disposePanels(home,homeGeometry);homeRows=[];homePanels=[];
    homeGeometry=new THREE.PlaneGeometry(settings.width,settings.height,12,8);
    for(let row=0;row<5;row++){
      const group=new THREE.Group();group.userData.y=(row-2)*settings.spacing;home.add(group);homeRows.push(group);
      for(let column=0;column<12;column++){
        const project=projects[modulo(column*5+row*2,projects.length)],mesh=panel(project,homeGeometry,true);
        mesh.userData.ring=(column+row*.5)/12*TAU+Math.PI/12;mesh.userData.spiral=column/12*TAU+Math.PI/12;mesh.userData.spiralY=(column/12-.5)*settings.spacing;
        mesh.userData.delay=.18+((column*5+row*7)%13)/13*.68;
        group.add(mesh);homePanels.push(mesh);
      }
    }
  }
  function calculateWorkMetrics(){
    const w=innerWidth,h=innerHeight,aspect=w/h,visibleH=2*Math.tan(THREE.MathUtils.degToRad(52)/2)*10,visibleW=visibleH*aspect;
    const mobile=w<600,tablet=h>w&&w>=600&&w<1280,cols=mobile?2:tablet?3:4;
    const usable=visibleW*(1-68/w);
    let width,gapX,gapY,height;
    if(mobile||tablet){
      const gx=mobile?.3:.7,gy=mobile?.2:.24,rows=mobile?3.4:4;
      width=Math.min(usable/(cols+(cols-1)*gx),visibleH/rows/(1+gy)*.75);height=width/.75;gapX=width*gx;gapY=height*gy;
    }else{
      width=Math.min(visibleH/(2.2+1.2*.92)*.75,(usable-144/w*visibleW)/(cols+(cols-1)*1.28));
      const safe=visibleW*.5-84/w*visibleW;
      const x=(cols*width+(cols-1)*width*1.28)*.5-width*.5,angle=Math.atan2(x,7),z=7*(1-Math.cos(angle));
      const projected=(x+width*.5*1.1*Math.cos(angle))*10/(10-z);
      if(projected>safe)width*=safe/projected;
      height=width/.75;gapX=width*1.28;gapY=height*.92;
    }
    return {cols,width,height,gapX,gapY,spacing:height+gapY,visibleH,visibleW,mobile,tablet,buffer:mobile?2:tablet?3:5};
  }
  function buildWorks(){
    disposePanels(works,worksGeometry);workPanels=[];workMetrics=calculateWorkMetrics();
    const m=workMetrics,items=projects.filter(p=>filter==='all'||p.category===filter);
    worksGeometry=new THREE.PlaneGeometry(m.width,m.height,1,12);
    const rows=Math.ceil(m.visibleH/m.spacing)+m.buffer*2;
    for(let index=0;index<rows;index++)for(let column=0;column<m.cols;column++){
      const logicalRow=index-m.buffer,project=items[modulo((logicalRow-1)*m.cols+column,items.length)],mesh=panel(project,worksGeometry);
      mesh.userData.row=logicalRow;mesh.userData.column=column;mesh.userData.delay=((index*3+column*7)%13)/13*.75;
      mesh.userData.x=-(m.cols*m.width+(m.cols-1)*m.gapX)/2+m.width/2+column*(m.width+m.gapX);
      mesh.userData.y=m.visibleH/2-m.height/2-m.gapY*.3-logicalRow*m.spacing;
      works.add(mesh);workPanels.push(mesh);
    }
    works.userData.rows=rows;works.userData.items=items;
  }
  function resize(){
    settings=responsiveSettings();
    qualityScale=1;resetQualitySamples();applyPixelRatio();renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.fov=view==='projetos'?52:settings.fov;camera.position.z=view==='projetos'?10:settings.z;camera.updateProjectionMatrix();
    logo.scale.setScalar(settings.model/logoExtent);
    institutionalSlot=null;
    if(innerWidth>=1024&&(view==='sobre'||view==='contato')){
      const hero=document.querySelector('#'+view+' .page-hero');
      const title=hero?.querySelector('.giant-title');
      const action=hero?.querySelector('.studio-scroll,.contact-scroll');
      if(title&&action){
        const top=title.offsetTop+title.offsetHeight+12;
        const bottom=action.offsetTop-16;
        const available=Math.max(0,bottom-top);
        institutionalSlot={center:(top+bottom)/2,scale:Math.min(1,available/(innerHeight*.44))};
      }
    }
    buildGrid();buildHome();buildWorks();
    if(focus)releaseFocus();
    invalidate();
  }
  resize();
  start=performance.now();

  function setView(next){
    if(next===view)return;
    view=next;vertical=verticalTarget=worksOffset=worksTarget=velocity=0;hovered=null;notifyHover(null);start=performance.now();
    resize();
  }
  function setLayout(next){layout=next;hovered=null;notifyHover(null);invalidate();}
  function setFilter(next){if(next===filter)return;filter=next;worksOffset=worksTarget=0;buildWorks();start=performance.now();invalidate();}
  function setPaused(next){paused=next;invalidate();}
  function setOverlay(next){overlay=next;if(next){hovered=null;notifyHover(null);}invalidate();}
  function setScroll(next){scroll=next;invalidate();}

  function getProjectAtPointer(){
    if(overlay||focus||!pointerInside||drag?.moved||!['inicio','projetos'].includes(view)||(view==='projetos'&&layout==='list'))return null;
    camera.updateMatrixWorld();world.updateMatrixWorld();raycaster.setFromCamera(pointer,camera);
    return raycaster.intersectObjects(view==='inicio'?homePanels:workPanels,false).find(hit=>hit.object.material.opacity>.4)?.object||null;
  }
  function movePointer(event){const rect=canvas.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);}
  canvas.addEventListener('pointermove',event=>{
    pointerInside=true;movePointer(event);invalidate();
    if(drag&&drag.id===event.pointerId){
      const dy=drag.lastY-event.clientY;drag.moved ||= Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>10;
      if(drag.moved){if(view==='inicio'){verticalTarget-=dy*.008;velocity=clamp(velocity+dy*.007,-2,2);}else worksTarget+=dy*.013;}
      drag.lastY=event.clientY;drag.delta=dy;
    }
  });
  canvas.addEventListener('pointerleave',()=>{pointerInside=false;hovered=null;notifyHover(null);invalidate();});
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||overlay)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,lastY:event.clientY,delta:0,moved:false};movePointer(event);pointerInside=true;canvas.setPointerCapture(event.pointerId);invalidate();
  });
  canvas.addEventListener('pointerup',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const moved=drag.moved,delta=drag.delta;drag=null;invalidate();
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    if(moved){if(view==='inicio'){verticalTarget-=delta*.028;velocity=clamp(velocity+delta*.0245,-2,2);}else worksTarget+=delta*.045;return;}
    movePointer(event);const mesh=getProjectAtPointer();if(mesh)onProject(mesh.userData.project.id,mesh);
  });
  canvas.addEventListener('pointercancel',()=>{drag=null;invalidate();});
  canvas.addEventListener('wheel',event=>{
    if(overlay||focus||!['inicio','projetos'].includes(view)||(view==='projetos'&&layout==='list'))return;
    event.preventDefault();invalidate();const delta=clamp(event.deltaY*(event.deltaMode===1?16:1),-1600,1600);
    if(view==='inicio'){verticalTarget-=delta*.005;velocity=clamp(velocity+delta*.004,-2,2);}else worksTarget+=delta*.014;
  },{passive:false});

  async function focusProject(source){
    if(focus||!source)return;
    if(paused||reduce())return;
    world.updateMatrixWorld();
    const clone=new THREE.Mesh(source.geometry,source.material.clone());
    source.getWorldPosition(clone.position);source.getWorldQuaternion(clone.quaternion);source.getWorldScale(clone.scale);clone.renderOrder=30;
    const visibleH=2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)*(camera.position.z-1.5);
    const targetWidth=visibleH*camera.aspect*(innerWidth<768?.65:.3),width=source.geometry.parameters.width;
    world.add(clone);
    return new Promise(resolve=>{focus={clone,source,from:clone.position.clone(),quaternion:clone.quaternion.clone(),scale:clone.scale.clone(),targetScale:targetWidth/width,start:performance.now(),resolve,done:false};invalidate();});
  }
  function releaseFocus(){
    if(focus){const current=focus;focus=null;world.remove(current.clone);current.clone.material.dispose();current.resolve();invalidate();}
  }
  function animateFocus(now,dt){
    focusOpacity=damp(focusOpacity,focus?0:1,6,dt);
    if(!focus)return;
    const t=clamp((now-focus.start)/1000,0,1),ease=1-Math.pow(1-t,3),clone=focus.clone;
    clone.position.lerpVectors(focus.from,new THREE.Vector3(0,0,1.5),ease);
    clone.quaternion.copy(focus.quaternion).slerp(new THREE.Quaternion(),ease);
    const scale=mix(focus.scale.x,focus.targetScale,ease);clone.scale.setScalar(scale);clone.material.opacity=1;
    if(t===1&&!focus.done){focus.done=true;focus.resolve();}
  }

  function animate(now){
    frame=0;
    if(!alive||document.hidden)return;
    const occluded=(view==='projetos'&&(layout==='list'||document.body.classList.contains('goals-open')))||document.body.classList.contains('case-open');
    if(occluded){resetQualitySamples();return;}
    const dt=Math.min(clock.getDelta(),.05);
    // A small, reversible reduction preserves legibility while keeping the GPU load bounded.
    if(isGallery()&&lastFrame&&now-lastFrame<100&&now-start>1800&&!overlay&&!focus){
      frameSamples++;frameTotal+=now-lastFrame;
      if(frameSamples>=45){
        const average=frameTotal/frameSamples;
        slowFrames=average>25?slowFrames+1:0;
        fastFrames=average<20?fastFrames+1:0;
        frameSamples=frameTotal=0;
        if(slowFrames>=2&&qualityScale===1){qualityScale=.9;applyPixelRatio();slowFrames=fastFrames=0;}
        else if(fastFrames>=2&&qualityScale<1){qualityScale=1;applyPixelRatio();slowFrames=fastFrames=0;}
      }
    }else{resetQualitySamples();}
    lastFrame=now;
    const gallery=isGallery();
    home.visible=view==='inicio';works.visible=view==='projetos'&&layout!=='list';
    background.visible=gallery;grid.visible=gallery;
    renderer.setClearColor(0x153c3b,gallery?1:0);
    animateFocus(now,dt);
    const elapsed=(now-start)/1000;
    const targetMorph=layout==='spiral'?1:0;
    morph=paused||reduce()?targetMorph:damp(morph,targetMorph,3.2,dt);
    const motion=!paused&&!reduce()&&!overlay&&!focus;
    const ambientMotion=motion&&elapsed<4.8;
    if(ambientMotion)motionTime+=dt;
    const speed=hovered?.3:1;
    const previousVertical=vertical;
    vertical=damp(vertical,verticalTarget,6.32,dt);
    const delta=vertical-previousVertical;
    velocity*=Math.pow(.92,dt*60);
    if(motion&&view==='inicio')rotation+=(.08+velocity)*dt*speed;
    const homeEntry=paused||reduce()?1:1-Math.pow(1-clamp(elapsed/1.4,0,1),3);
    const radius=settings.radius*mix(1,.72,morph)*mix(1.09,1,homeEntry),spiralScale=coarse()&&innerHeight>innerWidth?.88:1.26;
    const baseScale=mix(1,spiralScale,morph),range=settings.spacing*5;
    if(home.visible)for(const row of homeRows){
      row.userData.y-=delta;
      if(row.userData.y>range/2+settings.spacing)row.userData.y-=range;
      if(row.userData.y<-range/2-settings.spacing)row.userData.y+=range;
      row.position.y=row.userData.y;row.rotation.y=rotation;
      for(const mesh of row.children){
        const d=mesh.userData,a=mix(d.ring,d.spiral,morph),intro=paused||reduce()?1:clamp((elapsed-d.delay)/.76,0,1),ease=1-Math.pow(1-intro,3);
        mesh.position.set(Math.cos(a)*radius,d.spiralY*morph,Math.sin(a)*radius);
        mesh.rotation.y=-(a-Math.PI/2);
        d.scale=damp(d.scale,baseScale*(hovered===mesh?1.08:1),8,dt);mesh.scale.setScalar(d.scale*(.75+.25*ease));
        mesh.material.opacity=ease*focusOpacity;
        const wave=mesh.material.userData.wave;
        wave.time.value=motionTime;wave.bendX.value=paused?0:clamp(velocity*.12,-.22,.22);wave.bendY.value=paused?0:clamp(delta*.85,-.22,.22);
      }
    }

    worksOffset=damp(worksOffset,worksTarget,5,dt);
    const m=workMetrics,span=works.userData.rows*m.spacing,items=works.userData.items;
    if(works.visible)for(const mesh of workPanels){
      const d=mesh.userData;let y=d.y+worksOffset;
      const upper=m.visibleH/2+m.buffer*m.spacing,lower=upper-span;
      if(y>upper){const steps=Math.ceil((y-upper)/span);d.y-=steps*span;d.row+=steps*works.userData.rows;y=d.y+worksOffset;}
      else if(y<lower){const steps=Math.ceil((lower-y)/span);d.y+=steps*span;d.row-=steps*works.userData.rows;y=d.y+worksOffset;}
      const project=items[modulo((d.row-1)*m.cols+d.column,items.length)];
      if(d.project.id!==project.id){d.project=project;mesh.material.map=textures.get(project.id);}
      const desktop=!m.mobile&&!m.tablet,angle=Math.atan2(d.x,desktop?7:12);
      const edge=desktop?THREE.MathUtils.smoothstep(clamp(Math.abs(d.x)/Math.max((m.cols-1)*(m.width+m.gapX)/2,.0001),0,1),.22,1):1;
      const curved=angle*(desktop?mix(1,.58,edge):1),tilt=desktop?0:Math.atan2(y,12);
      mesh.position.set(d.x,y,(desktop?7:12)*(1-Math.cos(curved)*Math.cos(tilt)));
      mesh.rotation.set(tilt,-curved,0);
      const entrance=paused||reduce()?1:clamp((elapsed-d.delay)/.9,0,1);
      d.scale=damp(d.scale,1.1*(hovered===mesh?1.08:1),8,dt);mesh.scale.setScalar(d.scale*(.9+.1*entrance));mesh.material.opacity=entrance*focusOpacity;
    }
    if(view==='inicio'){grid.rotation.y=rotation*.09;grid.position.y=-vertical*.08;}
    else{grid.rotation.y=0;grid.position.y=modulo(worksOffset*.18+1.375,2.75)-1.375;}
    grid.material.color.setHex(view==='inicio'?0x0b2020:0xc5d1c2);
    grid.material.opacity=(view==='inicio'?.65*homeEntry:.35)*focusOpacity;

    logoEntrance=damp(logoEntrance,1,2.8,dt);
    const desktopHero=!gallery&&institutionalSlot!==null;
    const pageFade=gallery?1:desktopHero?1-THREE.MathUtils.smoothstep(scroll/innerHeight,.03,.36):clamp(1-scroll/(innerHeight*.6),0,1);
    logo.visible=view!=='projetos'&&pageFade>.005;
    if(!gallery){
      const phase=Math.min(elapsed/4.8,1);
      logo.rotation.y=-.3+(ambientMotion?Math.sin(phase*TAU)*.18*(1-phase):0);
    }else if(motion&&view==='inicio')logo.rotation.y=-rotation*2;
    else if(ambientMotion)logo.rotation.y=-.3+Math.sin(now*.00025)*.18;
    logo.rotation.z=-.2;
    const heroWorldHeight=2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)*camera.position.z;
    // Desktop institutional hero: lower at rest, move with the page, then fade before the form.
    const heroY=desktopHero?heroWorldHeight*(.5-(institutionalSlot.center-scroll)/innerHeight):-(scroll/innerHeight)*4;
    logo.position.set(0,gallery?0:heroY,0);
    const entry=paused||reduce()?1:logoEntrance;
    logo.scale.setScalar(settings.model/logoExtent*(gallery?(.9+.1*entry):1)*(desktopHero?institutionalSlot.scale:1));chrome.opacity=focusOpacity*entry*pageFade;
    if(!gallery&&(scroll>innerHeight||(desktopHero&&institutionalSlot.scale<=0)))logo.visible=false;
    if(now-lastPick>=32){const next=getProjectAtPointer();lastPick=now;if(next!==hovered){hovered=next;settleUntil=now+600;}notifyHover(hovered?.userData.project||null);}
    renderer.render(world,camera);renderedFrames++;
    const settling=now<settleUntil||Math.abs(focusOpacity-(focus?0:1))>.002||(focus&&!focus.done);
    const movingHome=home.visible&&(motion||Math.abs(vertical-verticalTarget)>.001||Math.abs(morph-targetMorph)>.001);
    const movingWorks=works.visible&&Math.abs(worksOffset-worksTarget)>.001;
    const entering=gallery?elapsed<2:logo.visible&&elapsed<4.8;
    if(settling||movingHome||movingWorks||entering)schedule();else {
      // Render the final, stationary cards at the full target resolution.
      if(qualityScale<1){qualityScale=1;applyPixelRatio();renderer.render(world,camera);renderedFrames++;}
      resetQualitySamples();
    }
  }
  schedule();
  const onResize=()=>resize();window.addEventListener('resize',onResize,{passive:true});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();alive=false;cancelAnimationFrame(frame);frame=0;document.removeEventListener('visibilitychange',onVisibility);onFailure();},{once:true});
  return {setView,setLayout,setFilter,setPaused,setOverlay,setScroll,focusProject,releaseFocus,
    diagnostics:()=>({webgl:renderer.capabilities.isWebGL2,view,layout,morph,rotation,homePanels:homePanels.length,worksPanels:workPanels.length,hovered:hovered?.userData.project.id||null,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,renderedFrames,pixelRatio:renderer.getPixelRatio()}),
    dispose(){alive=false;cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('resize',onResize);releaseFocus();disposePanels(home,homeGeometry);disposePanels(works,worksGeometry);for(const texture of textures.values())texture.dispose();logo.traverse(child=>child.geometry?.dispose());chrome.dispose();grid.geometry.dispose();grid.material.dispose();background.geometry.dispose();backgroundMaterial.dispose();environment.dispose();renderer.dispose();}
  };
}
