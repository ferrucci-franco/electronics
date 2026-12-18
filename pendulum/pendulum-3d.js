// 3D view of the real pendulum (From Galileo to Arduino, v01) beside the acquisition plot.
// The model (pendulum-model.js) and Three.js (lib/three-pendulum.min.js) load only the first time
// the 3D view is chosen. Classic scripts, no fetch: the page also works opened from a file.
// The page calls Pend3D.setAngle(deg) wherever it draws the 2D pendulum.
(function(){
  'use strict';

  // Geometry of the assembly (model frame: metres, Z up, as exported from Fusion).
  // Pivot = axis of the shaft and of the encoder, parallel to Y.
  const PIVOT = { x:-0.0590, z:0.0390 };
  // Parts that turn with the pendulum (names of the Fusion occurrences).
  const MOVING = /^(06a_shaft_hes|08_pendulum_weight|washer_M6_ISO7093_A2|nut_hex_M6_ISO4032_A2:(4|6|8))(:|$)/;
  // The threaded rod is drawn as a plain cylinder (its modelled thread was too heavy for a web page).
  const ROD = { x:-0.0590, y:-0.1124, z0:-0.4440, z1:0.0567, r:0.0030 };
  // Colours of the real parts that the Fusion export does not carry.
  // rule: [top-level part, sub-part (or null), test on the original colour (or null), material settings]
  const COLOURS = [
    [/^base_only(:|$)/, null, null, {rgb:[0.92,0.92,0.90]}],                                  // white PLA, like the box
    [/^M6_THREADED INSERT/, null, null, {hex:0xc9a43e, metal:0.6, rough:0.4}],                // brass inserts
    [/^DC185-IC185/, null, null, {hex:0x1c2f52, metal:0, rough:0.85}],                         // reset button, dark blue, matte
    [/^4mm Safety Banana Socket - MC 23\.3060-25:3$/, /Housing/, null, {hex:0x161616, metal:0, rough:0.6}], // GND, black
    [/^4mm Safety Banana Socket - MC 23\.3060-25:4$/, /Housing/, null, {hex:0xb3201b, metal:0, rough:0.6}], // Serial com, red
    [/^Encoder_HES/, null, c=>c.r>0.5, {hex:0xc4c8cc, metal:0.6, rough:0.35}],                // aluminium body
    [/^8DIG_Display_MAX7219/, /^7SEG_Display/, null, {hex:0x121212, metal:0, rough:0.5}]      // display body, black
  ];
  const STEEL = /^(screw_|nut_|washer_|rod_|95893A192)/;
  // 7-segment modules: 30 x 14 mm, 4 digits each; top face at z = 7 mm (frame of the STEP part).
  const SEG7 = { name:/^7SEG_Display:/, box:{x0:-8.5,x1:21.5,y0:-2,y1:12,z0:-3,z1:7}, pitch:7.6, h:9.0, w:4.6, t:0.9 };

  let st=null, loading=null, angle=0, active=false, queued=false;

  function loadScript(src){
    return new Promise((res,rej)=>{
      const s=document.createElement('script');
      s.src=src; s.onload=res; s.onerror=()=>rej(new Error('cannot load '+src));
      document.head.appendChild(s);
    });
  }

  function b64ToBuffer(b64){
    const bin=atob(b64), n=bin.length, out=new Uint8Array(n);
    for(let i=0;i<n;i++) out[i]=bin.charCodeAt(i);
    return out.buffer;
  }

  async function init(host){
    if(!window.PEND3D_LIB) await loadScript('lib/three-pendulum.min.js');
    if(!window.PENDULUM_GLB_B64) await loadScript('pendulum-model.js');
    const T=window.PEND3D_LIB;

    const renderer=new T.WebGLRenderer({antialias:true, alpha:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.domElement.style.cssText='width:100%;height:100%;display:block;touch-action:none';
    host.appendChild(renderer.domElement);

    const scene=new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, 0x8a8f99, 1.6));
    const sun=new T.DirectionalLight(0xffffff, 1.6); sun.position.set(-1.2, 2.0, 1.6); scene.add(sun);
    const fill=new T.DirectionalLight(0xffffff, 0.6); fill.position.set(1.5, 0.5, -1.0); scene.add(fill);

    const gltf=await new Promise((res,rej)=>{
      const loader=new T.GLTFLoader();
      loader.setMeshoptDecoder(T.MeshoptDecoder);
      loader.parse(b64ToBuffer(window.PENDULUM_GLB_B64), '', res, rej);
    });

    // Fusion is Z up, Three.js is Y up.
    const world=new T.Group(); world.rotation.x=-Math.PI/2;
    world.add(gltf.scene); scene.add(world);
    const root=gltf.scene.children[0]||gltf.scene;

    // Materials: the STEP gives colours only; plastic is matte, the fasteners look like steel.
    // Parts share materials in the file, so each mesh gets its own copy before it is changed.
    const nameOf=o=>(o.userData&&o.userData.name)||o.name||'';
    root.traverse(o=>{
      if(!o.isMesh) return;
      let top=o; while(top.parent && top.parent!==root) top=top.parent;
      const nm=nameOf(top);
      const subs=[]; for(let q=o; q&&q!==top; q=q.parent) subs.push(nameOf(q));
      const one=m=>{
        if(!m) return m;
        m=m.clone();
        if(/^ref_tabletop/.test(nm)){ m.color.setHex(0xc9a57c); m.metalness=0; m.roughness=0.85; }
        else if(STEEL.test(nm)){ m.metalness=0.55; m.roughness=0.35; }
        else { m.metalness=0.0; m.roughness=0.75; }
        for(const [part, sub, test, set] of COLOURS){
          if(!part.test(nm)) continue;
          if(sub && !subs.some(n=>sub.test(n))) continue;
          if(test && !test(m.color)) continue;
          if(set.rgb) m.color.setRGB(set.rgb[0], set.rgb[1], set.rgb[2]);
          if(set.hex!==undefined) m.color.setHex(set.hex);
          if(set.metal!==undefined) m.metalness=set.metal;
          if(set.rough!==undefined) m.roughness=set.rough;
        }
        return m;
      };
      o.material=Array.isArray(o.material)?o.material.map(one):one(o.material);
    });

    const display=buildDisplay(T, root);

    // Pivot on the shaft axis; the moving parts are re-parented to it without moving.
    const pivot=new T.Object3D();
    pivot.position.set(PIVOT.x, 0, PIVOT.z);
    root.add(pivot);
    world.updateMatrixWorld(true);
    const moving=root.children.filter(c=>MOVING.test((c.userData&&c.userData.name)||c.name||''));
    moving.forEach(c=>pivot.attach(c));

    const len=ROD.z1-ROD.z0;
    const rod=new T.Mesh(new T.CylinderGeometry(ROD.r, ROD.r, len, 20),
      new T.MeshStandardMaterial({color:0xb8bcc2, metalness:0.55, roughness:0.35}));
    rod.rotation.x=Math.PI/2;                       // cylinder along Z
    rod.position.set(ROD.x-PIVOT.x, ROD.y, (ROD.z0+ROD.z1)/2-PIVOT.z);
    pivot.add(rod);

    const camera=new T.PerspectiveCamera(30, 1, 0.01, 20);
    const controls=new T.OrbitControls(camera, renderer.domElement);
    controls.enableDamping=false;
    controls.addEventListener('change', requestRender);

    // Default view: in front of the pendulum (Fusion −Y), a little from the left and above,
    // so that a positive angle swings to the right, as in the 2D drawing. As in the 2D drawing,
    // the frame holds the whole circle of the swing (the simulation goes up to ±180°).
    world.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(world);
    const R=PIVOT.z-ROD.z0;                          // pivot to the end of the rod
    box.expandByPoint(new T.Vector3(PIVOT.x-R, PIVOT.z-R, box.min.z));
    box.expandByPoint(new T.Vector3(PIVOT.x+R, PIVOT.z+R, box.max.z));
    const center=box.getCenter(new T.Vector3());
    const size=box.getSize(new T.Vector3());
    const dir=new T.Vector3(-0.35, 0.30, 1).normalize();
    let userMoved=false;
    function homePosition(){
      const vf=camera.fov*Math.PI/180, hf=2*Math.atan(Math.tan(vf/2)*camera.aspect);
      const d=Math.max((size.y/2)/Math.tan(vf/2), (size.x/2)/Math.tan(hf/2))*1.02+size.z/2;
      return center.clone().add(dir.clone().multiplyScalar(d));
    }
    function resetView(){
      userMoved=false;
      controls.target.copy(center);
      camera.position.copy(homePosition());
      camera.up.set(0,1,0);
      controls.update();
    }
    controls.addEventListener('start', ()=>{ userMoved=true; });
    resetView();
    host.addEventListener('dblclick', resetView);

    st={T, renderer, scene, camera, controls, pivot, host, display, refit:()=>{ if(!userMoved) resetView(); }};
    const ro=new ResizeObserver(resize); ro.observe(host);
    resize();
    setAngle(angle);
  }

  // ── 8-digit display (MAX7219, two 4-digit modules): the STEP has plain blocks, the segments are
  // drawn here on their top faces and show the angle, as the real box does. ──
  const GLYPH={'0':'abcdef','1':'bc','2':'abdeg','3':'abcdg','4':'bcfg','5':'acdfg','6':'acdefg',
    '7':'abc','8':'abcdefg','9':'abcdfg','-':'g',' ':''};
  function buildDisplay(T, root){
    const mods=[];
    root.traverse(o=>{ if(SEG7.name.test((o.userData&&o.userData.name)||o.name||'')) mods.push(o); });
    if(!mods.length) return null;
    root.updateMatrixWorld(true);
    const rootInv=new T.Matrix4().copy(root.matrixWorld).invert();
    const offMat=new T.MeshStandardMaterial({color:0x3a1512, metalness:0, roughness:0.6});
    const onMat=new T.MeshBasicMaterial({color:0xff3420});
    const B=SEG7.box, H=SEG7.h, W=SEG7.w, t=SEG7.t;
    const SEGS={a:[0,H/2-t/2,W-t,t], g:[0,0,W-t,t], d:[0,-H/2+t/2,W-t,t],
      f:[-W/2+t/2,H/4,t,H/2-t], b:[W/2-t/2,H/4,t,H/2-t], e:[-W/2+t/2,-H/4,t,H/2-t], c:[W/2-t/2,-H/4,t,H/2-t],
      p:[W/2+0.9,-H/2+t/2,t,t]};
    const digits=[];
    mods.forEach(mod=>{
      // The meshes are quantized: find the frame of the STEP part (mm) from their bounding box.
      const box=new T.Box3();
      mod.traverse(o=>{ if(o.isMesh){ o.geometry.computeBoundingBox(); const bb=o.geometry.boundingBox.clone();
        if(o!==mod) bb.applyMatrix4(o.matrix); box.union(bb); } });
      const k=(box.max.x-box.min.x)/(B.x1-B.x0);                       // units per mm
      const g=new T.Group();
      g.position.set(box.min.x-B.x0*k, box.min.y-B.y0*k, box.min.z-B.z0*k);
      g.scale.setScalar(k);
      mod.add(g); g.updateMatrixWorld(true);
      // reading directions: right = +X of the assembly, up = +Y (labels of the lid)
      const toRoot=new T.Matrix4().multiplyMatrices(rootInv, g.matrixWorld);
      const ax=[new T.Vector3(1,0,0),new T.Vector3(-1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,-1,0)];
      const dirOf=v=>v.clone().transformDirection(toRoot);
      const right=ax.reduce((a,v)=>dirOf(v).x>dirOf(a).x?v:a);
      const up=new T.Vector3(0,0,1).cross(right);                       // upright seen from the top face
      const cx=(B.x0+B.x1)/2, cy=(B.y0+B.y1)/2;
      for(let i=0;i<4;i++){
        const off=(i-1.5)*SEG7.pitch;
        const dg=new T.Group();
        dg.matrixAutoUpdate=false;
        dg.matrix.makeBasis(right, up, new T.Vector3(0,0,1));
        if(Math.abs(right.y)>0.5) dg.matrix.setPosition(cx, cy+right.y*off, B.z1+0.05);
        else dg.matrix.setPosition(cx+right.x*off, cy, B.z1+0.05);
        g.add(dg);
        const segs={};
        for(const [n,[x,y,w,h]] of Object.entries(SEGS)){
          const m=new T.Mesh(new T.PlaneGeometry(w,h), offMat);
          m.position.set(x,y,0); dg.add(m); segs[n]=m;
        }
        dg.updateMatrixWorld(true);
        const pos=new T.Vector3().setFromMatrixPosition(dg.matrixWorld).applyMatrix4(rootInv);
        digits.push({segs, x:pos.x});
      }
    });
    digits.sort((a,b)=>a.x-b.x);                                       // left to right
    let last=null;
    return function(deg){
      let txt=deg.toFixed(2);                                           // e.g. -12.34
      const chars=[], dots=[];
      for(const ch of txt){ if(ch==='.'&&chars.length) dots[chars.length-1]=true; else chars.push(ch); }
      while(chars.length>digits.length){ chars.pop(); }
      const pad=digits.length-chars.length;
      const key=chars.join('')+'|'+dots.join(',');
      if(key===last) return; last=key;
      digits.forEach((d,i)=>{
        const j=i-pad, ch=j>=0?chars[j]:' ', on=GLYPH[ch]||'';
        for(const n of 'abcdefg') d.segs[n].material=on.includes(n)?onMat:offMat;
        d.segs.p.material=(j>=0&&dots[j])?onMat:offMat;
      });
    };
  }

  function resize(){
    if(!st) return;
    const w=st.host.clientWidth, h=st.host.clientHeight;
    if(!w||!h) return;
    st.renderer.setSize(w, h, false);
    st.camera.aspect=w/h; st.camera.updateProjectionMatrix();
    st.refit();
    requestRender();
  }

  function requestRender(){
    if(!st||queued) return;
    queued=true;
    requestAnimationFrame(()=>{
      queued=false;
      if(!active||!st.host.clientWidth) return;
      st.renderer.render(st.scene, st.camera);
    });
  }

  // angle in degrees, 0 = hanging down, positive = bob to the right seen from the front
  function setAngle(deg){
    if(typeof deg!=='number'||!isFinite(deg)) return;
    angle=deg;
    if(!st) return;
    st.pivot.rotation.y=-deg*Math.PI/180;
    if(st.display) st.display(deg);
    requestRender();
  }

  async function show(on, host){
    active=!!on;
    if(!active) return;
    if(!st){
      if(!loading) loading=init(host).catch(err=>{ loading=null; throw err; });
      await loading;
    }
    resize();
  }

  window.Pend3D={ setAngle, show, isActive:()=>active };

  // ── 2D / 3D switch in the pendulum panel ──
  const TXT={
    FR:{loading:'Chargement du modèle 3D…', hint:'Glisser : tourner · molette : zoom · double-clic : vue initiale', error:'Le modèle 3D n\u2019a pas pu être chargé (WebGL indisponible ?).'},
    EN:{loading:'Loading the 3D model…', hint:'Drag: rotate · wheel: zoom · double-click: initial view', error:'The 3D model could not be loaded (WebGL unavailable?).'},
    ES:{loading:'Cargando el modelo 3D…', hint:'Arrastrar: girar · rueda: zoom · doble clic: vista inicial', error:'No se pudo cargar el modelo 3D (¿WebGL no disponible?).'}
  };
  function txt(k){
    const l=(typeof curLang!=='undefined'&&TXT[curLang])?curLang:'EN';
    return TXT[l][k];
  }
  let hintTimer=0;
  function message(k, ms){
    const m=document.getElementById('pend3dMsg'); if(!m) return;
    clearTimeout(hintTimer);
    if(!k){ m.hidden=true; return; }
    m.textContent=txt(k); m.hidden=false;
    if(ms) hintTimer=setTimeout(()=>{ m.hidden=true; }, ms);
  }

  function wire(){
    const canvas=document.getElementById('pendulumCanvas');
    const host=document.getElementById('pend3dHost');
    const btns=document.querySelectorAll('.pend-view-btn');
    if(!canvas||!host||!btns.length) return;
    btns.forEach(b=>b.addEventListener('click', async()=>{
      const is3d=b.dataset.view==='3d';
      btns.forEach(x=>x.classList.toggle('active', x===b));
      canvas.style.visibility=is3d?'hidden':'';
      host.hidden=!is3d;
      if(!is3d){ message(null); show(false); return; }
      if(!st) message('loading');
      try{
        await show(true, host);
        if(typeof currentAngle!=='undefined') setAngle(currentAngle);
        if(active) message('hint', 4000);
      }catch(err){
        console.error(err);
        message('error');
      }
    }));
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
