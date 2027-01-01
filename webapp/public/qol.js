import { bindServices } from "./services.js";
// The original Svelte application lives in Foundry. A control key belongs to
// one view only. Coordinates here are for layout, never handed to Foundry.
export function setupQol({$,el,t,request,getCatalog,refresh,fail}) {
  const panel=$("qol"),surface=$("qolSurface"),photo=$("qolImage"),layer=$("qolControls");
  const hint=$("qolStatus"), note=s=>hint.textContent=s;
  let frame,wait=false,tick,timer,clickTimer,focus,dirty,stamp=0,compact=false;
  let polling=false,closeAfterPoll=false;
  const services=bindServices({$,el,t,send});
  const setBusy=value=>{
    wait=value;
    for(const node of layer.querySelectorAll("input"))node.readOnly=value;
    panel.setAttribute("aria-busy",String(value));
    $("qolBack").disabled=$("qolRefresh").disabled=value;
    $("qolExit").disabled=value && (!polling || closeAfterPoll);
    $("qolOffer").disabled=value;
  };
  const blank=()=>{
    services.start(false);
    closeAfterPoll=false;
    ++stamp;
    clearTimeout(timer);clearTimeout(clickTimer);clearInterval(tick);
    timer=tick=frame=dirty=focus=null;
    $("qolItems").replaceChildren();
    $("qolBag").hidden=true;
    photo.removeAttribute("src");
    layer.replaceChildren();
    surface.hidden=true;
    $("qolBack").hidden=true;
    $("qolTitle").textContent="Request Trade QOL";
    note("");
  };
  function reset(){
    blank();signal(false);setBusy(false);
    if(panel.open)panel.close();
    $("deskBody").classList.remove("compactGM");
    $("quickGM").setAttribute("aria-expanded","false");
  }
  async function send(op,params={}) {
    if(wait || !panel.open || !getCatalog() || (dirty && op!=="close"))return;
    if(op==="close"){clearTimeout(timer);dirty=null}
    clearTimeout(clickTimer);clickTimer=null;
    const run=stamp;
    polling=op==="poll";
    setBusy(true);
    if(op!=="poll")note(t("Aggiornamento…","Updating…"));
    try {
      const result=await request("qol",{nonce:getCatalog().nonce,selection:{op,key:frame?.key,...params}});
      if(run!==stamp)return;
      if(result.closed){
        blank();panel.close();
        try{await refresh()}catch(e){fail(e)}return;
      }
      if(!result.same){
        if(!result.picture || !result.key)throw Error("changed");
        frame=result;
        draw();
        if(result.unavailable)note(t("Il servizio non è disponibile. Verifica orari, permessi e distanza.","Service unavailable. Check opening hours, permissions and range."));
        else if(result.kind==="service" && !result.controls.some(c=>c.mode!=="scroll"))
          note(t("Nessuna operazione disponibile per questo personaggio. Controlla le condizioni nella finestra.","No actions are available for this character. Check the conditions in the window."));
        else note("");
      }
    }catch(error){
      if(run!==stamp)return;
      if(error.message==="session"){reset();fail(error);return}
      services.start(false);
      surface.hidden=true;
      $("qolBack").hidden=true;
      clearTimeout(timer);frame=null;dirty=focus=null;
      layer.replaceChildren();
      $("qolItems").replaceChildren();
      $("qolBag").hidden=true;
      if(op==="close"){reset();return}
      note(error.message==="disabled"?
        t("Attiva Request Trade QOL nelle impostazioni del mondo.","Enable Request Trade QOL in the world settings."):
        error.message==="uncertain"?t("Verifica l’inventario prima di riprovare.","Check inventory before retrying."):
        t("La finestra è cambiata. Premi Aggiorna per riaprirla.","Window changed. Refresh to reopen it."));
    }finally{
      polling=false;
      setBusy(false);
      if(closeAfterPoll && run===stamp && panel.open){
        closeAfterPoll=false;
        await send("close");
      }
    }
  }
  function launch(merchant=false,overview=false){
    if(wait || panel.open || !getCatalog())return;
    blank();
    services.start(overview);
    const args={};
    if(merchant){
      const index=[...$("party").children].findIndex(b=>b.getAttribute("aria-pressed")==="true");
      const hero=getCatalog().players?.[index];
      if(!hero)return;
      Object.assign(args,{merchant:true,actor:hero.actor,player:hero.player});
    }
    signal(false);
    panel.showModal();
    send("open",args);
    tick=setInterval(()=>{
      if(panel.open && !document.hidden && !wait && !dirty && !clickTimer && frame && !layer.contains(document.activeElement) && document.activeElement!==$("qolItems"))
        send("poll");
    },2200);
  }
  function change(c,node) {
    clearTimeout(timer);
    focus={index:frame.controls.indexOf(c),start:node.selectionStart};
    dirty={id:c.id,value:node.value};
    timer=setTimeout(function commit(){
      if(wait){timer=setTimeout(commit,80);return}
      if(!dirty)return;
      const update=dirty;
      dirty=null;
      send("field",update);
    },c.field==="search"?270:400);
  }
  function control(c,index) {
    const [x,y,w,h]=c.bounds;
    const node=el(c.mode==="field"?"input":c.mode==="select"?"select":"button");
    node.setAttribute("aria-label",c.label||t("Controllo","Control"));
    node.dataset.control=c.action||c.mode;
    node.title=c.label||"";
    if(c.checked!==undefined)node.setAttribute("aria-pressed",c.checked);
    Object.assign(node.style,{left:x/frame.width*100+"%",top:y/frame.height*100+"%",width:w/frame.width*100+"%",height:h/frame.height*100+"%"});
    if(c.mode==="field"){
      node.type=c.field; node.value=c.value; node.maxLength=200;
      node.autocomplete="off";
      node.oninput=()=>{if(!wait)change(c,node)};
      node.onfocus=()=>{focus={index,start:node.selectionStart}};
      node.onblur=()=>{if(!dirty&&!wait)focus=null};
      node.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();node.blur()}};
    }else if(c.mode==="select"){
      c.options.forEach(([label,disabled])=>{
        const option=new Option(label);option.disabled=disabled;node.add(option);
      });
      node.selectedIndex=c.index;
      node.onchange=()=>{focus=null;send("select",{id:c.id,index:node.selectedIndex})};
    }else{
      node.type="button";
      const activate=intent=>{
        if(wait || dirty)return;
        focus=null;
        if((["buy","give"].includes(c.action) || (frame.kind==="trade" && c.finalize)) &&
          !window.confirm(t("Confermi in Foundry?","Confirm in Foundry?")+" "+c.label))return;
        send("click",{id:c.id,intent});
      };
      node.onclick=e=>{
        if(c.withdraw){
          if(window.confirm(t("Prelevare questo oggetto dal deposito?","Withdraw this item from the vault?")))activate("withdraw");
          return;
        }
        if(!c.double||e.detail===0)return activate();
        if(dirty||wait)return;
        clearTimeout(clickTimer);
        clickTimer=setTimeout(()=>activate(),280);
      };
      if(c.double)node.ondblclick=()=>{clearTimeout(clickTimer);activate("double")};
      if(c.context)node.oncontextmenu=e=>{e.preventDefault();activate("context")};
    }
    return node;
  }
  function draw(){
    const keep=focus;
    const img=frame;
    surface.dataset.kind=img.kind;
    photo.src="data:image/png;base64,"+img.picture;
    $("qolTitle").textContent=img.title||"Request Trade QOL";
    $("qolBack").hidden=!img.canBack;
    surface.hidden=false;
    surface.style.width=Math.ceil(img.width)+"px";
    surface.style.aspectRatio=img.width+" / "+img.height;
    const bag=$("qolItems");
    const previous=bag.selectedOptions[0]?.text;
    const items=img.inventory || [];
    $("qolBag").hidden=!items.length;
    bag.replaceChildren(...items.map(i=>new Option(i.name+" · "+i.type,i.id)));
    const selected=[...bag.options].find(o=>o.text===previous);
    if(selected)selected.selected=true;
    services.update(img);
    const nodes=img.controls.map((c,i)=>c.mode!=="scroll"&&control(c,i));
    layer.replaceChildren(...nodes.filter(Boolean));
    const input=nodes[keep?.index];
    focus=null;
    if(input && input.tagName==="INPUT"){
      input.focus({preventScroll:true});
      if(typeof keep.start==="number"&&input.type!=="number")input.setSelectionRange(keep.start,keep.start);
    }
  }
  function scroll(x,y,delta){
    if(!frame||wait||dirty)return;
    const rect=surface.getBoundingClientRect();
    const tx=(x-rect.left)*frame.width/rect.width,ty=(y-rect.top)*frame.height/rect.height;
    const zone=frame.controls.filter(c=>{
      const [l,t,w,h]=c.bounds;
      return c.mode==="scroll"&&(delta>0?c.down:c.up)&&tx>=l&&tx<=l+w&&ty>=t&&ty<=t+h;
    }).at(-1);
    if(!zone)return false;
    focus=null;send("scroll",{id:zone.id,delta:Math.round(delta)});return true;
  }
  surface.onwheel=e=>{
    if(e.ctrlKey)return;
    if(scroll(e.clientX,e.clientY,e.deltaY*(e.deltaMode===1?20:1)))e.preventDefault();
  };
  let touch;
  surface.ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null};
  surface.ontouchend=e=>{
    if(!touch)return;
    const dy=touch.clientY-e.changedTouches[0].clientY;
    if(Math.abs(dy)>18)scroll(touch.clientX,touch.clientY,dy*2);
    touch=null;
  };
  $("qolOffer").onclick=()=>{
    if(wait || !$("qolItems").value)return;
    if(frame?.bagAction==="deposit" && !window.confirm(t("Depositare nel Vault? ","Deposit in vault? ")+$("qolItems").selectedOptions[0].text))return;
    send("offer",{id:$("qolItems").value});
  };
  function exitPanel(){
    // Serialize the close behind a background refresh, never a transaction.
    if(wait && polling){
      closeAfterPoll=true;
      $("qolExit").disabled=true;
      return;
    }
    if(!wait)send("close");
  }
  $("qolExit").onclick=exitPanel;
  panel.oncancel=e=>{e.preventDefault();exitPanel()};
  $("qolRefresh").onclick=()=>{focus=null;send("open")};
  $("qolBack").onclick=()=>{focus=null;send("back")};
  $("qolZoom").onclick=()=>{
    compact=!compact;
    surface.classList.toggle("actual",compact);
    $("qolZoom").textContent=compact?t("Adatta","Fit"):"100%";
  };
  let checking=false;
  function signal(incoming){
    const button=$("openQol");
    button.classList.toggle("incoming",incoming);
    button.textContent=incoming?t("● Invito di scambio","● Trade invitation"):"Request Trade QOL";
  }
  setInterval(async()=>{
    const active=getCatalog();
    if(!active || wait || panel.open || document.hidden || checking || $("session").hidden)return;
    checking=true;
    try{
      const data=await request("qol",{selection:{op:"inbox"}});
      if(active===getCatalog() && !panel.open)signal(data.incoming);
    }catch(error){
      if(error.message==="session" && active===getCatalog())fail(error);
    }finally{checking=false}
  },4500);
  $("openQol").onclick=$("tradeGM").onclick=()=>launch();
  $("openServices").onclick=()=>launch(false,true);
  $("openUniversal").onclick=()=>launch(true);
  return {reset};
}
