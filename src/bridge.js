// The viewer iframe is sandboxed WITHOUT allow-same-origin, so the parent cannot touch
// window.pptxPlayer directly. This script is injected into the converted document and
// relays commands/state over postMessage.
const bridgeSource = (token) => `(function(){
  var TOKEN=${JSON.stringify(token)};
  // The player starts on DOMContentLoaded (after this script runs), so patch it the first time it exists.
  // Running past the last slide must not black out the stage: the player's end() toggles a black
  // overlay that toolbar commands cannot dismiss. Stay on the last slide instead.
  function p(){
    var pl=window.pptxPlayer;
    if(pl && !pl.ipPatched){ pl.ipPatched=true; pl.end=function(){}; }
    return pl;
  }
  function snap(){
    var pl=p(); if(!pl) return null;
    var o=pl.order(), s=pl.state();
    return {index:Math.max(0,o.indexOf(s.slide)), total:o.length, slide:s.slide, step:s.step, steps:s.steps, running:s.running, transition:s.transition};
  }
  var last='';
  function push(){
    var s=snap(); if(!s) return;
    var j=JSON.stringify(s); if(j===last) return; last=j;
    parent.postMessage({interpoint:'state',token:TOKEN,state:s},'*');
  }
  addEventListener('message',function(e){
    if(e.source!==parent) return;
    var d=e.data||{}, pl=p(); if(!pl||d.interpoint!=='cmd') return;
    var o=pl.order();
    if(pl.blank && pl.blank.style.display==='block') pl.blank.style.display='none';
    if(d.cmd==='next') pl.next();
    else if(d.cmd==='prev') pl.prev();
    else if(d.cmd==='first') pl.goto(o[0]);
    else if(d.cmd==='last') pl.goto(o[o.length-1]);
    else if(d.cmd==='goto') pl.goto(o[d.index]);
    else if(d.cmd==='seek') pl.seek(o[d.index], d.step||0, d.t||0);
    push();
  });
  setInterval(push,100);
  addEventListener('load',function(){push();});
})();`;

/** Inject the bridge. `token` identifies this deck; the viewer drops messages carrying any other token. */
export function injectBridge(html, token) {
  const tag = `<script>${bridgeSource(token)}</script>`;
  const i = html.lastIndexOf('</body>');
  return i < 0 ? html + tag : html.slice(0, i) + tag + html.slice(i);
}
