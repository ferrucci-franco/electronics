// 3D views of the real pendulum (From Galileo to Arduino, v01):
//  · Introduction › Dispositif expérimental: always shown, swinging on its own (40°, light damping,
//    then back slowly to 40° and released again); names of the parts under the mouse.
//  · Acquisition: 2D / 3D switch in the animation panel; the page calls Pend3D.setAngle(deg)
//    wherever it draws the 2D pendulum.
// The model (pendulum-model.js) and Three.js (lib/three-pendulum.min.js) load once, when a view first
// needs them. Classic scripts, no fetch: the page also works opened from a file.
(function(){
  'use strict';

  // ── Geometry of the assembly (model frame: metres, Z up, as exported from Fusion) ──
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

  // ── Names of the parts (labels under the mouse) ──
  const PARTS = [
    [/^06a_shaft_hes/,        {FR:'Axe du pendule (imprimé)', EN:'Pendulum shaft (printed)', ES:'Eje del péndulo (impreso)'}],
    [/^Encoder_HES/,          {FR:'Codeur incrémental (voies A et B en quadrature)', EN:'Incremental encoder (channels A and B in quadrature)', ES:'Encoder incremental (canales A y B en cuadratura)'}],
    [/^encoder_support|^07a_encoder_mount/, {FR:'Support du codeur (imprimé)', EN:'Encoder mount (printed)', ES:'Soporte del encoder (impreso)'}],
    [/^KP001/,                {FR:'Palier à roulement', EN:'Bearing block', ES:'Soporte con rodamiento'}],
    [/^rod_threaded/,         {FR:'Tige filetée M6', EN:'M6 threaded rod', ES:'Varilla roscada M6'}],
    [/^08_pendulum_weight/,   {FR:'Masse (imprimée)', EN:'Weight (printed)', ES:'Masa (impresa)'}],
    [/^04_electronics_box/,   {FR:'Boîtier électronique (Arduino UNO)', EN:'Electronics box (Arduino UNO)', ES:'Caja electrónica (Arduino UNO)'}],
    [/^8DIG_Display/,         {FR:'Afficheur 8 chiffres (MAX7219) : angle en degrés', EN:'8-digit display (MAX7219): angle in degrees', ES:'Display de 8 dígitos (MAX7219): ángulo en grados'}],
    [/^DC185-IC185/,          {FR:'Bouton reset', EN:'Reset button', ES:'Botón reset'}],
    [/Banana Socket.*:1$/,    {FR:'Douille banane : voie A du codeur (quadrature)', EN:'Banana socket: encoder channel A (quadrature)', ES:'Ficha banana: canal A del encoder (cuadratura)'}],
    [/Banana Socket.*:2$/,    {FR:'Douille banane : voie B du codeur (quadrature)', EN:'Banana socket: encoder channel B (quadrature)', ES:'Ficha banana: canal B del encoder (cuadratura)'}],
    [/Banana Socket.*:3$/,    {FR:'Douille banane : GND', EN:'Banana socket: GND', ES:'Ficha banana: GND'}],
    [/Banana Socket.*:4$/,    {FR:'Douille banane : Serial com', EN:'Banana socket: Serial com', ES:'Ficha banana: Serial com'}],
    [/^base_only|^01_base_plate/, {FR:'Base (imprimée)', EN:'Base plate (printed)', ES:'Base (impresa)'}],
    [/^support_vertical|^support_horizontal|^0[23]_(vertical|horizontal)_support/, {FR:'Bride de fixation à la table (imprimée)', EN:'Table clamp (printed)', ES:'Sujeción a la mesa (impresa)'}],
    [/^cable_encoder/,        {FR:'Câble du codeur', EN:'Encoder cable', ES:'Cable del encoder'}],
    [/^M6_THREADED INSERT/,   {FR:'Insert fileté M6 (laiton)', EN:'M6 threaded insert (brass)', ES:'Inserto roscado M6 (latón)'}],
    [/^screw_SHCS_M6/,        {FR:'Vis CHC M6 × 30', EN:'M6 × 30 socket head screw', ES:'Tornillo Allen M6 × 30'}],
    [/^screw_HHCS_M6/,        {FR:'Vis tête hexagonale M6 × 25', EN:'M6 × 25 hex head screw', ES:'Tornillo hexagonal M6 × 25'}],
    [/^nut_hex_M6/,           {FR:'Écrou M6', EN:'M6 nut', ES:'Tuerca M6'}],
    [/^washer_M6/,            {FR:'Rondelle large M6', EN:'M6 wide washer', ES:'Arandela ancha M6'}],
    [/^95893A192/,            {FR:'Vis du couvercle', EN:'Lid screw', ES:'Tornillo de la tapa'}],
    [/^ref_tabletop/,         {FR:'Table', EN:'Table', ES:'Mesa'}]
  ];

  const TXT={
    FR:{loading:'Chargement du modèle 3D…', hint:'Glisser : tourner · molette : zoom · double-clic : vue initiale', hintIntro:'Sur le modèle : glisser pour tourner, molette pour zoomer · survoler une pièce pour voir son nom', error:'Le modèle 3D n\u2019a pas pu être chargé (WebGL indisponible ?).'},
    EN:{loading:'Loading the 3D model…', hint:'Drag: rotate · wheel: zoom · double-click: initial view', hintIntro:'On the model: drag to rotate, wheel to zoom · point at a part to see its name', error:'The 3D model could not be loaded (WebGL unavailable?).'},
    ES:{loading:'Cargando el modelo 3D…', hint:'Arrastrar: girar · rueda: zoom · doble clic: vista inicial', hintIntro:'Sobre el modelo: arrastrar para girar, rueda para zoom · pasar el mouse sobre una pieza para ver su nombre', error:'No se pudo cargar el modelo 3D (¿WebGL no disponible?).'}
  };
  // language of the page: setLang() writes it on <html lang> (the app's curLang is not visible from here)
  const lang=()=>{ const l=(document.documentElement.lang||'').slice(0,2).toUpperCase(); return TXT[l]?l:'FR'; };
  const txt=k=>TXT[lang()][k];
  const nameOf=o=>(o.userData&&o.userData.name)||o.name||'';

  // ── Assets: loaded and parsed once, shared by the views ──
  let assets=null;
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
  function loadAssets(){
    if(!assets) assets=(async()=>{
      // ?v: the phones keep old copies (GitHub Pages: 10 min); change it when these files change
      if(!window.PEND3D_LIB) await loadScript('lib/three-pendulum.min.js?v=2');
      if(!window.PENDULUM_GLB_B64) await loadScript('pendulum-model.js?v=2');
      const T=window.PEND3D_LIB;
      const gltf=await new Promise((res,rej)=>{
        const loader=new T.GLTFLoader();
        loader.setMeshoptDecoder(T.MeshoptDecoder);
        loader.parse(b64ToBuffer(window.PENDULUM_GLB_B64), '', res, rej);
      });
      return {T, gltf};
    })().catch(err=>{ assets=null; throw err; });
    return assets;
  }

  // ── One view: renderer, scene, camera, controls ──
  // opts.frameDeg: swing (±deg) that the initial frame must hold; opts.dir: direction of the camera;
  // opts.labels: names under the mouse; opts.panY: vertical finger moves scroll the page (phones).
  function createViewer(host, opts){
    const v={ angle:0, active:false, st:null, queued:false };

    v.ready=loadAssets().then(({T, gltf})=>{
      const renderer=new T.WebGLRenderer({antialias:true, alpha:true});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
      renderer.outputColorSpace=T.SRGBColorSpace;
      renderer.domElement.style.cssText='width:100%;height:100%;display:block;touch-action:'+(opts.panY?'auto':'none');
      host.appendChild(renderer.domElement);

      const scene=new T.Scene();
      scene.add(new T.HemisphereLight(0xffffff, 0x8a8f99, 1.6));
      const sun=new T.DirectionalLight(0xffffff, 1.6); sun.position.set(-1.2, 2.0, 1.6); scene.add(sun);
      const fill=new T.DirectionalLight(0xffffff, 0.6); fill.position.set(1.5, 0.5, -1.0); scene.add(fill);

      // Fusion is Z up, Three.js is Y up. Each view has its own copy of the model.
      const world=new T.Group(); world.rotation.x=-Math.PI/2;
      const model=gltf.scene.clone(true);
      world.add(model); scene.add(world);
      const root=model.children[0]||model;

      // Materials: the STEP gives colours only; plastic is matte, the fasteners look like steel.
      // Parts share materials in the file, so each mesh gets its own copy before it is changed.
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
      root.children.filter(c=>MOVING.test(nameOf(c))).forEach(c=>pivot.attach(c));

      const len=ROD.z1-ROD.z0;
      const rod=new T.Mesh(new T.CylinderGeometry(ROD.r, ROD.r, len, 20),
        new T.MeshStandardMaterial({color:0xb8bcc2, metalness:0.55, roughness:0.35}));
      rod.name='rod_threaded_M6x500'; rod.userData.name='rod_threaded_M6x500';
      rod.rotation.x=Math.PI/2;                       // cylinder along Z
      rod.position.set(ROD.x-PIVOT.x, ROD.y, (ROD.z0+ROD.z1)/2-PIVOT.z);
      pivot.add(rod);

      const camera=new T.PerspectiveCamera(30, 1, 0.01, 20);
      const controls=new T.OrbitControls(camera, renderer.domElement);
      controls.enableDamping=false;
      controls.addEventListener('change', ()=>v.requestRender());

      // Initial view: in front of the pendulum (Fusion −Y), a little from the left and above, so that
      // a positive angle swings to the right, as in the 2D drawing. The frame holds the assembly and
      // the bob over ±frameDeg.
      world.updateMatrixWorld(true);
      const box=new T.Box3().setFromObject(world);
      const R=PIVOT.z-ROD.z0;                          // pivot to the end of the rod
      for(let a=-opts.frameDeg; a<=opts.frameDeg; a+=5){
        const r=a*Math.PI/180;                        // world: x = model x, y = model z
        box.expandByPoint(new T.Vector3(PIVOT.x+R*Math.sin(r), PIVOT.z-R*Math.cos(r), (box.min.z+box.max.z)/2));
      }
      const center=box.getCenter(new T.Vector3());
      const size=box.getSize(new T.Vector3());
      const dir=new T.Vector3(opts.dir[0], opts.dir[1], opts.dir[2]).normalize();
      let userMoved=false;
      function homePosition(){
        const vf=camera.fov*Math.PI/180, hf=2*Math.atan(Math.tan(vf/2)*camera.aspect);
        const d=Math.max((size.y/2)/Math.tan(vf/2), (size.x/2)/Math.tan(hf/2))*1.04+size.z/2;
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

      v.st={T, renderer, scene, camera, controls, pivot, root, display, refit:()=>{ if(!userMoved) resetView(); }};
      if(opts.labels) addLabels(v, host);
      if(opts.modelOnly) modelOnly(v, host);
      new ResizeObserver(()=>v.resize()).observe(host);
      v.resize();
      v.setAngle(v.angle);
      return v;
    });

    v.resize=function(){
      const st=v.st; if(!st) return;
      const w=host.clientWidth, h=host.clientHeight;
      if(!w||!h) return;
      st.renderer.setSize(w, h, false);
      st.camera.aspect=w/h; st.camera.updateProjectionMatrix();
      st.refit();
      v.requestRender();
    };
    v.requestRender=function(){
      if(!v.st||v.queued) return;
      v.queued=true;
      requestAnimationFrame(()=>{
        v.queued=false;
        if(!v.active||!host.clientWidth) return;
        v.st.renderer.render(v.st.scene, v.st.camera);
      });
    };
    // angle in degrees, 0 = hanging down, positive = bob to the right seen from the front
    v.setAngle=function(deg){
      if(typeof deg!=='number'||!isFinite(deg)) return;
      v.angle=deg;
      if(!v.st) return;
      v.st.pivot.rotation.y=-deg*Math.PI/180;
      if(v.st.display) v.st.display(deg);
      v.requestRender();
    };
    v.setActive=function(on){ v.active=!!on; if(v.active) v.requestRender(); };
    return v;
  }

  // ── In a page that scrolls: the wheel and the drag act on the view only over the model itself;
  // elsewhere the wheel scrolls the page and a press does nothing. ──
  function modelOnly(v, host){
    host.addEventListener('wheel', e=>{
      if(!v.over) e.stopImmediatePropagation();          // OrbitControls never sees it: the page scrolls
    }, {capture:true, passive:true});
    host.addEventListener('pointerdown', e=>{
      if(v.overModel(e.clientX, e.clientY)) return;
      e.stopImmediatePropagation();
      v.hideLabel();
    }, {capture:true});
    // Fingers: OrbitControls sets touch-action:none, which blocks the scroll of the page over the
    // whole box. The page may scroll again ('auto': Safari on iPhone ignores 'pan-y', and then 'none'
    // stayed); a touch that starts on the model cancels the scroll in touchstart, so that it turns
    // the model instead.
    v.st.renderer.domElement.style.touchAction='auto';
    host.addEventListener('touchstart', e=>{
      const t=e.touches[0];
      if(t && v.overModel(t.clientX, t.clientY)) e.preventDefault();
    }, {passive:false});
  }

  // ── Names of the parts under the mouse (or under a tap on a phone) ──
  function addLabels(v, host){
    const {T, camera, root, pivot, renderer}=v.st;
    const ray=new T.Raycaster(), ndc=new T.Vector2();
    const tag=document.createElement('div');
    tag.className='p3d-label'; tag.hidden=true; host.appendChild(tag);
    let hot=null, down=null, tapTimer=0;
    const partOf=o=>{ while(o && o.parent!==root && o.parent!==pivot) o=o.parent; return o; };
    const labelOf=part=>{ const nm=nameOf(part); const hit=PARTS.find(([re])=>re.test(nm)); return hit?hit[1][lang()]:null; };
    // highlight: the part turns blue (its own colour is kept to come back to)
    const ACCENT=new T.Color(0x2f80ff);
    function highlight(part, on){
      if(!part) return;
      part.traverse(o=>{
        if(!o.isMesh||o.userData.seg) return;
        (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
          if(!m||!m.color) return;
          if(!m.userData.base) m.userData.base=m.color.clone();
          if(on){ m.color.copy(m.userData.base).lerp(ACCENT, 0.65); if(m.emissive) m.emissive.setHex(0x0a2a6e); }
          else { m.color.copy(m.userData.base); if(m.emissive) m.emissive.setHex(0x000000); }
        });
      });
    }
    function pick(x, y, any){
      const r=renderer.domElement.getBoundingClientRect();
      ndc.set(((x-r.left)/r.width)*2-1, -((y-r.top)/r.height)*2+1);
      ray.setFromCamera(ndc, camera);
      const hits=ray.intersectObject(root, true);
      if(any) return hits.length?hits[0]:null;
      for(const h of hits){ const p=partOf(h.object); const l=p&&labelOf(p); if(l) return {part:p, label:l}; }
      return null;
    }
    v.hideLabel=()=>show(null);
    v.overModel=(x,y)=>!!pick(x,y,true);
    function show(found, x, y){
      if((found&&found.part)!==hot){ highlight(hot,false); hot=found?found.part:null; highlight(hot,true); v.requestRender(); }
      if(!found){ tag.hidden=true; return; }
      const r=host.getBoundingClientRect();
      tag.textContent=found.label; tag.hidden=false;
      const tw=tag.offsetWidth;
      tag.style.left=Math.max(4, Math.min(r.width-tw-4, x-r.left+14))+'px';
      tag.style.top=Math.max(4, y-r.top-30)+'px';
    }
    renderer.domElement.addEventListener('pointermove', e=>{
      if(e.pointerType!=='mouse') return;
      if(e.buttons){ show(null); return; }                // rotating
      const r=renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX-r.left)/r.width)*2-1, -((e.clientY-r.top)/r.height)*2+1);
      ray.setFromCamera(ndc, camera);
      const hits=ray.intersectObject(root, true);
      v.over=hits.length>0;
      let found=null;
      for(const h of hits){ const p=partOf(h.object); const l=p&&labelOf(p); if(l){ found={part:p, label:l}; break; } }
      show(found, e.clientX, e.clientY);
    });
    renderer.domElement.addEventListener('pointerleave', e=>{ if(e.pointerType==='mouse'){ v.over=false; show(null); } });   // a finger also "leaves" after each tap
    renderer.domElement.addEventListener('pointerdown', e=>{ down={x:e.clientX, y:e.clientY}; });
    renderer.domElement.addEventListener('pointerup', e=>{
      if(e.pointerType==='mouse'||!down) return;
      if(Math.hypot(e.clientX-down.x, e.clientY-down.y)>8) return;   // a drag, not a tap
      show(pick(e.clientX, e.clientY), e.clientX, e.clientY);
      clearTimeout(tapTimer); tapTimer=setTimeout(()=>show(null), 2500);
    });
  }

  // ── 8-digit display (MAX7219, two 4-digit modules): the STEP has plain blocks, the segments are
  // drawn here on their top faces and show the angle in whole degrees, as the real box does. ──
  const GLYPH={'0':'abcdef','1':'bc','2':'abdeg','3':'abcdg','4':'bcfg','5':'acdfg','6':'acdefg',
    '7':'abc','8':'abcdefg','9':'abcdfg','-':'g',' ':''};
  function buildDisplay(T, root){
    const mods=[];
    root.traverse(o=>{ if(SEG7.name.test(nameOf(o))) mods.push(o); });
    if(!mods.length) return null;
    root.updateMatrixWorld(true);
    const rootInv=new T.Matrix4().copy(root.matrixWorld).invert();
    const offMat=new T.MeshStandardMaterial({color:0x3a1512, metalness:0, roughness:0.6});
    const onMat=new T.MeshBasicMaterial({color:0xff3420});
    const B=SEG7.box, H=SEG7.h, W=SEG7.w, t=SEG7.t;
    const SEGS={a:[0,H/2-t/2,W-t,t], g:[0,0,W-t,t], d:[0,-H/2+t/2,W-t,t],
      f:[-W/2+t/2,H/4,t,H/2-t], b:[W/2-t/2,H/4,t,H/2-t], e:[-W/2+t/2,-H/4,t,H/2-t], c:[W/2-t/2,-H/4,t,H/2-t]};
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
          m.position.set(x,y,0); m.userData.seg=true; dg.add(m); segs[n]=m;
        }
        dg.updateMatrixWorld(true);
        const pos=new T.Vector3().setFromMatrixPosition(dg.matrixWorld).applyMatrix4(rootInv);
        digits.push({segs, x:pos.x});
      }
    });
    digits.sort((a,b)=>a.x-b.x);                                       // left to right
    let last=null;
    return function(deg){
      // whole degrees, no decimal point, as the real box shows it
      const chars=[...String(Math.round(deg)).replace(/^-0$/,'0')].slice(-digits.length);
      const key=chars.join('');
      if(key===last) return; last=key;
      const pad=digits.length-chars.length;
      digits.forEach((d,i)=>{
        const j=i-pad, ch=j>=0?chars[j]:' ', on=GLYPH[ch]||'';
        for(const n of 'abcdefg') d.segs[n].material=on.includes(n)?onMat:offMat;
      });
    };
  }

  // ── Introduction: the pendulum swings on its own ──
  // θ'' = −(g/L)·sin θ − c·θ' from 40°, light damping; when it has nearly stopped, it goes back
  // slowly to 40° and is released again.
  const SWING={ th0:40, w2:9.81/0.43, c:0.16, stopDeg:1.5, back:4.0, hold:0.8 };
  function startIntro(){
    const host=document.getElementById('setup3dHost');
    if(!host) return;
    // the model (≈ 2 MB) loads only when the section comes near the screen
    const near=new IntersectionObserver(es=>{
      if(!es[0].isIntersecting) return;
      near.disconnect(); introView(host);
    }, {rootMargin:'400px 0px'});
    near.observe(host);
  }
  function introView(host){
    const hint=document.getElementById('setup3dHint');
    const v=createViewer(host, {frameDeg:SWING.th0+5, dir:[-0.55,0.32,1], labels:true, panY:true, modelOnly:true});
    let th=SWING.th0*Math.PI/180, om=0, phase='swing', t0=0, from=0, last=0, raf=0, visible=false;
    const setHint=()=>{ if(hint) hint.textContent=txt('hintIntro'); };
    function step(now){
      raf=0;
      if(!visible||document.hidden) return;
      const dt=last?Math.min(0.05,(now-last)/1000):0; last=now;
      if(phase==='swing'){
        for(let s=0, n=Math.max(1,Math.ceil(dt/0.002)), h=dt/n; s<n; s++){
          om+=(-SWING.w2*Math.sin(th)-SWING.c*om)*h;          // semi-implicit Euler
          th+=om*h;
        }
        const amp=Math.acos(Math.max(-1, 1-(0.5*om*om)/SWING.w2-(1-Math.cos(th))));   // amplitude from the energy
        if(amp*180/Math.PI<SWING.stopDeg){ phase='back'; t0=now; from=th; }
      }else if(phase==='back'){
        const u=Math.min(1,(now-t0)/1000/SWING.back), e=(1-Math.cos(Math.PI*u))/2;
        th=from+(SWING.th0*Math.PI/180-from)*e;
        if(u>=1){ phase='hold'; t0=now; }
      }else if(now-t0>SWING.hold*1000){ phase='swing'; om=0; }
      v.setAngle(th*180/Math.PI);
      raf=requestAnimationFrame(step);
    }
    function run(on){
      visible=on; v.setActive(on);
      if(on&&!raf){ last=0; raf=requestAnimationFrame(step); }
    }
    if(hint) hint.textContent=txt('loading');
    v.ready.then(()=>{
      setHint();
      new IntersectionObserver(es=>run(es[0].isIntersecting), {threshold:0.05}).observe(host);
      document.addEventListener('visibilitychange', ()=>{ if(!document.hidden&&visible) run(true); });
    }).catch(err=>{ console.error(err); if(hint) hint.textContent=txt('error'); });
    document.querySelectorAll('.lang-btn').forEach(b=>b.addEventListener('click', ()=>setTimeout(()=>{ if(v.st) setHint(); },0)));
  }

  // ── Acquisition: 2D / 3D switch in the pendulum panel ──
  let acq=null, hintTimer=0;
  function message(k, ms){
    const m=document.getElementById('pend3dMsg'); if(!m) return;
    clearTimeout(hintTimer);
    if(!k){ m.hidden=true; return; }
    m.textContent=txt(k); m.hidden=false;
    if(ms) hintTimer=setTimeout(()=>{ m.hidden=true; }, ms);
  }
  function wireAcq(){
    const canvas=document.getElementById('pendulumCanvas');
    const host=document.getElementById('pend3dHost');
    const btns=document.querySelectorAll('.pend-view-btn');
    if(!canvas||!host||!btns.length) return;
    btns.forEach(b=>b.addEventListener('click', async()=>{
      const is3d=b.dataset.view==='3d';
      btns.forEach(x=>x.classList.toggle('active', x===b));
      canvas.style.visibility=is3d?'hidden':'';
      host.hidden=!is3d;
      if(!is3d){ message(null); if(acq) acq.setActive(false); return; }
      if(!acq){
        message('loading');
        acq=createViewer(host, {frameDeg:180, dir:[-0.35,0.30,1], labels:false, panY:false});
      }
      acq.setActive(true);
      try{
        await acq.ready;
        acq.resize();
        if(acq.active) message('hint', 4000);
      }catch(err){
        console.error(err); acq=null; message('error');
      }
    }));
  }

  window.Pend3D={ setAngle:deg=>{ if(acq) acq.setAngle(deg); } };

  function boot(){ wireAcq(); startIntro(); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
