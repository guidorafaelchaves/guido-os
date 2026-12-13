/* Parametric point field. Repaint only on resize. */
(() => {
  const canvas = document.getElementById('wave');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  function draw() {
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if(!w || !h) return;
    const ratio=Math.min(devicePixelRatio || 1,2);
    canvas.width=Math.round(w*ratio); canvas.height=Math.round(h*ratio);
    ctx.scale(w*ratio/760,h*ratio/340);
    const glow=ctx.createRadialGradient(485,178,0,485,178,269);
    glow.addColorStop(0,'#0d6fc035');
    glow.addColorStop(1,'#095f9600');
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,760,340);
    const palette=ctx.createLinearGradient(205,233,715,125);
    palette.addColorStop(0,'#1687b5');palette.addColorStop(.38,'#33fff2');
    palette.addColorStop(.68,'#53b4ff');palette.addColorStop(.96,'#9073ff');
    ctx.fillStyle=palette;
    ctx.globalCompositeOperation='lighter';
    let seed=81;
    const random=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<440;i++){
      ctx.globalAlpha=random()*.38;
      const r=random()*1.2+.18;
      ctx.beginPath();ctx.arc(random()*730,random()*300+18,r,0,Math.PI*2);ctx.fill();
    }
    for(let j=0;j<55;j++) {
      const v=j/54;
      ctx.globalAlpha=(.24+.58*Math.pow(Math.sin(v*3.14),2))*(.67+.33*Math.cos(v*16));
      ctx.beginPath();
      for(let i=0;i<=154;i++) {
        const t=i/154;
        const x=750*t+40*(v-.5);
        const y=177+63*(v-.5)+Math.sin(9*t-1.9+v*3.8)*73 + Math.cos(12*t+v*2.9)*26 + 27*Math.sin(t*3+v*4);
        const radius=.55+.64*(1-v)+.37*Math.cos(t*14+v*7);
        ctx.moveTo(x+radius,y);ctx.arc(x,y,radius,0,Math.PI*2);
      }
      ctx.fill();
    }
  }
  draw();
  if (window.ResizeObserver) new ResizeObserver(draw).observe(canvas);
})();