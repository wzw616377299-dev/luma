'use strict';

// A folded curtain, seen from below. Each column is a ray: the path of
// its foot, the height of the emission and its brightness vary separately.
(() => {
  const sky = document.querySelector('.lights');
  const canvas = document.getElementById('aurora');
  const night = document.getElementById('stars');
  if (!sky || !canvas || !night) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const simple = navigator.connection?.saveData || (navigator.hardwareConcurrency || 8) <= 2;
  let seed = 91807;
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const dots = Float32Array.from({length:4096},()=>rand()-.5);
  const clamp = x => Math.min(1,Math.max(0,x));
  const mix = (a,b,t) => a+(b-a)*t;
  function noise(x) {
    const i = Math.floor(x), f = x-i;
    return mix(dots[i&4095],dots[(i+1)&4095],f*f*(3-2*f));
  }
  function curve(line,x) {
    const t = clamp(x)*(line.length-1);
    const i = Math.min(line.length-2, Math.floor(t)), f = t-i;
    const a = line[Math.max(0,i-1)], b=line[i], c=line[i+1], d=line[Math.min(line.length-1,i+2)];
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
  }

  // The near and far folds overlap at different angles. The long, relatively
  // quiet trough on the left is for the headline, even at the brightest phase.
  const sheets = [
    {path:[.38,.55,.66,.70,.68,.61,.41,.32,.28,.35,.47,.46,.38,.23,.15,.10,.05],
      power:[.54,.16,.09,.13,.44,.53,.14,.52,.78],height:.48,phase:6,bend:.025,colour:[.26,.34,1]},
    {path:[.61,.69,.78,.81,.81,.76,.67,.56,.39,.29,.40,.54,.61,.54,.47,.32,.25],
      power:[.50,.18,.16,.23,.68,.9,.55,.84,.92],height:.47,phase:11,bend:.038,colour:[.13,.72,.98]},
    {path:[.52,.66,.73,.77,.80,.80,.76,.66,.58,.53,.58,.67,.69,.61,.50,.34,.16],
      power:[.85,.29,.24,.54,1.03,.92,.53,.98,1.1],height:.56,phase:1,bend:.052,colour:[.13,.96,.59]}
  ];

  // These samples form a triangle strip, not a bitmap translated across the sky.
  // Extra samples along the foot preserve narrow folds when the view is wide.
  const samples=1840, stride=8;
  const strip=new Float32Array((samples+1)*stride*2);
  const {sin,cos}=Math;
  function geometry(layer,t,tall,entrance) {
    const l=sheets[layer], p=l.phase, field=t*.13;
    for(let i=0,k=0;i<=samples;i++){
      const u=i/samples*1.34-.17;
      const v=u+.016*sin(10*u+p+t*.28)+.01*cos(23*u-p-field);
      const fold=sin(25*v+p+field)+.41*sin(53*v-1.6*p-t*.21)+.13*sin(101*v+p+t*.19);
      const x=u+.005*fold;
      const H=curve(l.path,u)+.037*sin(11*v+p-t*.23)+.014*sin(50*v-p+field)
        +.006*noise(35*v+p*83+t*.15)+l.bend*.51*fold;
      const y=tall ? .524+(H-.54)*.72+.07*sin(4*u) : H;
      const height=l.height*(tall ? .62 : 1)*(.94+.31*noise(12*v+p)+.43*noise(39*u+field+p*13)
        +.34*noise(115*u+p*10)+.14*noise(358*u+p*33));
      const z=3*p+u+.0018*sin(t*.61+v*15);
      const rays=.90+.62*noise(34*z+field)+.50*noise(91*z-field)+.74*noise(169*z)
        +.70*noise(486*z+field)+.53*noise(945*z)+.31*noise(1663*z);
      const power=tall ? .32+.55*Math.abs(x-.5)*1.6 : curve(l.power,u);
      const strength=power*(.72+.24*sin(15*v+p+t*.41)+.42*noise(8*z-field));
      const front=clamp((entrance*1.65-x+.05)*2.1);
      const intensity=Math.max(.06,strength)*(.30+.7*front)*(1.01+.27*cos(u*32+p+field));
      const dx=(.51-x)*(tall ? .38 : .28)+.019*sin(11*u+field+p);
      const hue=clamp(.51+.46*sin(v*9+p+.31*t)+noise(10*v+p)*.44);
      for(let j=0;j<2;j++){
        const h=j ? 1 : -.36;
        const d=h*height;
        strip[k++]=x+dx*d;strip[k++]=y-d;
        strip[k++]=h;strip[k++]=intensity;strip[k++]=Math.max(.15,rays);
        strip[k++]=l.colour[0];
        strip[k++]=l.colour[1]*(.8+.24*hue);
        strip[k++]=l.colour[2]*(1.19-.32*hue);
      }
    }
  }

  const vertex='attribute vec2 point;attribute vec3 ray;attribute vec3 tint;'+
    'varying vec3 vRay; varying vec3 vTint;void main(){vRay=ray;vTint=tint;'+
    'gl_Position=vec4(point.x*2.-1.,1.-point.y*2.,0.,1.);}';
  const fragment='precision mediump float; varying vec3 vRay; varying vec3 vTint;'+
    'void main(){float h=vRay.x;float a=max(h,0.);float b=min(h,0.);'+
    'float fall=(1.-a)*(1.-a)*exp(21.*b);'+
    'float core=exp(-abs(h-.038)*13.0);float glow=exp(-abs(h)*6.);'+
    'vec3 rgb=mix(vTint,vec3(.48,.22,.96),smoothstep(.12,.86,a));'+
    'float light=fall*(.17+.49*vRay.z)+core*.19+glow*.13;'+
    'gl_FragColor=vec4(rgb*light*vRay.y,1.);}';
  function renderer() {
    const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
    if(!gl)return null;
    const program=gl.createProgram();
    for(const [stage,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(stage);
      gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,strip.byteLength,gl.DYNAMIC_DRAW);
    for(const [name,n,start] of [['point',2,0],['ray',3,2],['tint',3,5]]) {
      const id=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,n,gl.FLOAT,false,stride*4,start*4);
    }
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    return (t,tall,entrance)=>{
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
      for(let j=0;j<sheets.length;j++){
        geometry(j,t,tall,entrance);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,strip);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,(samples+1)*2);
      }
    };
  }

  // A quiet sky with a low, distant ridgeline. Drawn only on layout changes.
  function landscape(ctx,w,h,mobile) {
    seed=8237;
    const skyPaint=ctx.createLinearGradient(0,0,0,h);
    for(const [stop,c] of [[0,'#030a1c'],[.38,'#09172c'],[.72,'#0e2540'],[.85,'#1b3c58'],[1,'#080e21']])
      skyPaint.addColorStop(stop,c);
    ctx.fillStyle=skyPaint;ctx.fillRect(0,0,w,h);
    for(let i=0;i<w*h/1350;i++){
      const x=rand()*w,y=rand()*h*.86,s=rand()**6;
      ctx.globalAlpha=(.26+s*.62)*clamp((h*.87-y)/(.27*h));
      ctx.fillStyle='#e4f6ff';
      ctx.beginPath();ctx.arc(x,y,.29+.81*s,0,Math.PI*2);ctx.fill();
      if(s>.87){
        const a=ctx.createRadialGradient(x,y,0,x,y,5);
        a.addColorStop(0,'#c7eaff88');a.addColorStop(1,'#90ccff00');
        ctx.fillStyle=a;ctx.fillRect(x-5,y-5,10,10);
      }
    }
    ctx.globalAlpha=1;
    const range=mobile ? .047 : .091;
    for(let n=0;n<3;n++){
      const color=ctx.createLinearGradient(0,h*.79,0,h);
      color.addColorStop(0,['#18324a','#101e36','#061325'][n]);color.addColorStop(1,'#080e21');
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,h);
      for(let x=0;x<=w;x++){
        const u=x/w+3.01*n;
        let e=.53*noise(u*9)+.31*noise(u*28)+.19*noise(u*74)+.09*noise(u*174)+.05*noise(u*369)+.027*noise(u*924);
        const y=.894+.028*n-range*(e+Math.pow(2*x/w-1,2)*(.88-.09*n));
        ctx.lineTo(x,y*h);
      }
      ctx.lineTo(w,h);ctx.fill();
    }
  }

  // A non-WebGL fallback. The same sampled
  // ray paths are painted once, without a per-frame readback or image encoder.
  function paintStill(ctx,w,h,tall) {
    ctx.save();ctx.globalCompositeOperation='lighter';
    for(let i=0;i<sheets.length;i++) {
      geometry(i,0,tall,1);
      for(let j=0;j<strip.length;j+=16){
        const x=strip[j]*w,y=strip[j+1]*h,X=strip[j+8]*w,Y=strip[j+9]*h;
        const g=ctx.createLinearGradient(x,y,X,Y);
        const rgb=[5,6,7].map(k=>Math.round(strip[j+k]*236)).join(',');
        const a=Math.min(1,strip[j+3]*(.26+.65*strip[j+4]));
        for(const [stop,v] of [[0,0],[.21,.12],[.28,1],[.43,.43],[.66,.09],[1,0]])
          g.addColorStop(stop,'rgba('+rgb+','+(v*a)+')');
        ctx.strokeStyle=g;ctx.lineWidth=w*1.34/samples;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
      }
    }
    ctx.restore();
  }

  let draw=null;
  if(!simple)try{draw=renderer()}catch{}
  let shown=true, frame=0, last=0, seconds=0, tall=false;
  function tick(now){
    if(!last) last=now;
    const elapsed=now-last;
    if(elapsed>=1000/(tall?18:24)-1){
      seconds+=Math.min(.08,elapsed*.001);last=now;
      draw(seconds,tall,clamp(.18+seconds*.62));
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);last=0;
    const play=draw && shown && !document.hidden && !reduced.matches;
    if(play)frame=requestAnimationFrame(tick);
    else if(draw&&reduced.matches)draw(0,tall,1);
  }
  function size() {
    const w=sky.clientWidth,h=sky.clientHeight;
    if(!w||!h)return;
    tall=w<=740;
    const ratio=Math.min(devicePixelRatio||1,1.6,1900/w,1500/h);
    night.width=Math.ceil(w*ratio);night.height=Math.ceil(h*ratio);
    const ctx=night.getContext('2d');if(!ctx)return;
    ctx.scale(ratio,ratio);landscape(ctx,w,h,tall);
    if(draw){
      const r=Math.min(ratio,1450/w,1100/h);
      canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
      draw(seconds,tall,reduced.matches?1:clamp(.18+seconds*.62));
    }else paintStill(ctx,w,h,tall);
    sync();
  }
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();draw=null;size()});
  canvas.addEventListener('webglcontextrestored',()=>{draw=renderer();size()});
  size();
  if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{shown=entry.isIntersecting;sync()}).observe(sky);
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  let timer;
  const resize=()=>{clearTimeout(timer);timer=setTimeout(size,160)};
  if('ResizeObserver' in window)new ResizeObserver(resize).observe(sky);
  else window.addEventListener('resize',resize,{passive:true});
})();
