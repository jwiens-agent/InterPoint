// The viewer iframe is sandboxed WITHOUT allow-same-origin, so the parent cannot touch
// window.pptxPlayer directly. This script is injected into the converted document and
// relays commands/state over postMessage.
const BRIDGE = `(function(){
  function p(){return window.pptxPlayer;}
  function snap(){
    var pl=p(); if(!pl) return null;
    var o=pl.order(), s=pl.state();
    return {index:Math.max(0,o.indexOf(s.slide)), total:o.length, slide:s.slide, step:s.step, steps:s.steps, running:s.running};
  }
  var last='';
  function push(){
    var s=snap(); if(!s) return;
    var j=JSON.stringify(s); if(j===last) return; last=j;
    parent.postMessage({interpoint:'state',state:s},'*');
  }
  addEventListener('message',function(e){
    if(e.source!==parent) return;
    var d=e.data||{}, pl=p(); if(!pl||d.interpoint!=='cmd') return;
    var o=pl.order();
    if(d.cmd==='next') pl.next();
    else if(d.cmd==='prev') pl.prev();
    else if(d.cmd==='first') pl.goto(o[0]);
    else if(d.cmd==='last') pl.goto(o[o.length-1]);
    else if(d.cmd==='goto') pl.goto(o[d.index]);
    push();
  });
  setInterval(push,100);
  addEventListener('load',function(){push();});
})();`;

export function injectBridge(html) {
  const tag = `<script>${BRIDGE}</script>`;
  const i = html.lastIndexOf('</body>');
  return i < 0 ? html + tag : html.slice(0, i) + tag + html.slice(i);
}
