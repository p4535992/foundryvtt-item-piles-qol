// Run inside the isolated Foundry session. Only application-owned controls in a
// permitted trade window are reachable. No browser coordinates or selectors are
// accepted from the HTTP client.
function nativeSession({world,user,role}){
  const moduleId="item-piles-qol", directoryId=moduleId+"-trade-directory";
  const gm=role==="gm";
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  const game=globalThis.game;
  const valid=()=>game===globalThis.game && game.ready && game.socket?.connected &&
    game.world.id===world && game.user?.id===user && (gm?game.user.role===4:[1,2].includes(game.user.role));
  const enabled=()=>game.modules.get(moduleId)?.active && game.modules.get(moduleId)?.api?.ready &&
    game.modules.get("item-piles")?.active && game.settings.get(moduleId,"enableTransfers") &&
    game.settings.get(moduleId,"enableTradeDirectory");
  const apps=()=>[...new Set([...foundry.applications.instances.values(),...Object.values(ui.windows)])];
  const element=app=>app?.element instanceof Element?app.element:app?.element?.[0];
  const visible=root=>root?.isConnected && root.clientWidth && root.clientHeight && !root.hidden;
  const text=(s,n=170)=>String(s||"").replace(/\s+/g," ").trim().slice(0,n);
  const mark="data-companion-trade";
  let before,dir,frame,choices=new Map(),itemPreview=false;
  // Keys are the live directory panel identifiers. Never enumerate actors to
  // synthesize services: the native list already applies scene and user rules.
  const groups=new Set(["Merchants","Vaults","Banks","Auctions","GroupInventories",
    "Composters","Appraisers","Workbenches","Enchanters","Loot"]);
  const families=[
    ["item-pile-merchant-","Merchants"],["merchant-qol-","Merchants"],
    ["item-pile-vault-","Vaults"],["item-pile-inventory-","Loot"],["container-qol-","Loot"],
    ["bank-teller-qol-","Banks"],["bank-management-qol-","Banks"],["auctioneer-qol-","Auctions"],
    ["quartermaster-qol-","GroupInventories"],["composter-qol-","Composters"],
    ["appraiser-qol-","Appraisers"],["workbench-qol-","Workbenches"],["enchanter-qol-","Enchanters"]
  ];
  const family=app=>families.find(([prefix])=>String(app?.id||"").startsWith(prefix))?.[1];
  const serviceDialogs=new WeakMap();
  let pendingService;
  function expectDialog(w){
    if(w.type!=="service" && w.type!=="serviceDialog")return;
    pendingService={parent:w.type==="service"?w.app:serviceDialogs.get(w.app),
      previous:new Set(applicationsVisible()),until:Date.now()+6500};
  }
  function applicationsVisible(){
    return apps().filter(a=>visible(element(a)));
  }
  function serviceDialog(app,root){
    const owner=serviceDialogs.get(app);
    if(owner)return visible(element(owner));
    const requested=pendingService;
    if(!requested || requested.until<Date.now() || requested.previous.has(app) ||
       !visible(element(requested.parent)))return false;
    const id=String(app.id||"");
    const modal=app.constructor.name==="DialogV2" && root.matches("dialog") &&
      root.querySelector(".dialog-content") && root.querySelector("button[data-action]") &&
      !root.querySelector("input[type=file],.editor,textarea,[contenteditable=true]");
    const pile=/^item-pile-(buy-item-dialog|drop-currency|drop-item)-/.test(id) &&
      root.classList.contains("item-piles-app");
    const warning=app.constructor.name==="TJSDialog" && root.classList.contains("tjs-dialog") &&
      root.querySelector("button") && !root.querySelector("input,select,textarea");
    if(!modal&&!pile&&!warning)return false;
    serviceDialogs.set(app,requested.parent);
    pendingService=null;
    return true;
  }
  const picked=()=>element(dir)?.querySelector?.('button[data-kind=source][aria-pressed=true]')?.dataset.id;
  function actorFor(id){
    if(!id)return;
    const doc=foundry.utils?.fromUuidSync?.(id);
    const actor=doc?.documentName==="Token"?doc.actor:doc;
    if(actor?.documentName==="Actor" && actor.isOwner && !actor.pack &&
       !game.itempiles?.API?.isValidItemPile(actor))return actor;
  }
  function protection(){
    const actor=actorFor(picked());
    const base=actor?.isToken?game.actors.get(actor.id):actor;
    const info={online:Boolean(game.users?.activeGM),source:text(actor?.name)};
    if(base?.type==="character" && game.system?.id==="dnd5e"){
      const enabled=k=>game.settings.settings?.has(moduleId+"."+k) && game.settings.get(moduleId,k);
      const locked=enabled("enableSheetProtection") && base.getFlag(moduleId,"sheetLocked")!==false;
      info.money=Boolean(locked && enabled("sheetProtectionCurrency"));
      info.items=Boolean(locked && enabled("sheetProtectionInventory"));
    }
    return info;
  }
  function directoryRows(root){
    const rows=[];
    for(const n of root.querySelectorAll("button.tile[data-kind=source],button.tile[data-kind=pile]")){
      const group=n.closest("[data-panel]")?.dataset.panel;
      const source=n.dataset.kind==="source";
      if(source?!["ActAs","OwnedActors"].includes(group):!groups.has(group))continue;
      if(!n.getClientRects().length || n.closest("[hidden],[inert]") || getComputedStyle(n).visibility!=="visible")continue;
      const disabled=!eligible(n,root);
      const id=crypto.randomUUID();
      if(!disabled)choices.set(id,{n,mode:"visit",group,source,actor:picked(),stamp:stamp(n)});
      rows.push({id,group:source?"actors":group,label:text(n.innerText||n.title),
        disabled,selected:n.getAttribute("aria-pressed")==="true",
        state:text(n.querySelector("[data-availability]")?.dataset.availability,28)});
    }
    return rows;
  }
  // Auctioneer positions its tabs below the frame. The view picker can
  // also be in the title bar. Export just these controls in a separate row.
  function navigation(root,service){
    const tabs=[];
    const selector=service==="Auctions"?".pile-body > .tabs > .tab,select[data-qol-view]":"select[data-qol-view]";
    for(const n of root.querySelectorAll(selector)){
      if(!n.getClientRects().length || n.closest("[hidden],[inert],.editor,.description,.enriched,[aria-hidden=true]") ||
        getComputedStyle(n).visibility!=="visible" || n.matches(":disabled"))continue;
      if(n.tagName==="SELECT"){
        for(const [index,opt] of [...n.options].entries()){
          if(opt.disabled||!["default","standard","qol","native"].includes(opt.value))continue;
          const id=crypto.randomUUID();
          choices.set(id,{n,index,option:opt,value:opt.value,mode:"nav",stamp:stamp(n)});
          tabs.push({id,label:text(opt.text),selected:n.selectedIndex===index});
        }
      }else{
        const id=crypto.randomUUID();
        choices.set(id,{n,mode:"nav",stamp:stamp(n)});
        tabs.push({id,label:text(n.innerText),selected:n.classList.contains("active")});
      }
    }
    return tabs;
  }
  function gridAccess(app){
    let access;
    const unsubscribe=app.store?.gridData?.subscribe?.(value=>{access=value});
    if(typeof unsubscribe==="function")unsubscribe();
    return access;
  }
  function dropTarget(w){
    const {app,root,type}=w;
    if(type==="trade")return {actor:app.store.leftTraderActor,
      zone:root.querySelector(".item-piles-character-header.trader"),action:"trade"};
    if(type!=="service" || !game.users?.activeGM)return;
    const actor=actorFor(picked());
    if(!actor)return;
    if(family(app)==="Auctions"){
      const zone=root.querySelector(".pile-body .main");
      if(zone && !zone.querySelector(".no-access,.noAccess"))return {actor,zone,action:"auction"};
    }
    if(family(app)==="Vaults" && app.recipient===actor &&
       gridAccess(app)?.canDepositItems && typeof app.onDropData==="function"){
      return {actor,zone:root.querySelector(".item-piles-grid-background"),action:"deposit"};
    }
  }
  const serviceSelector=[
    "nav.tabs .item",".pile-body .tab",".item-list-entry .item-row",".item-row",".currency-expand",
    ".item-piles-clickable",".item-piles-clickable-link",".price-group-container",
    ".item-piles-clickable-green",".item-piles-clickable-red","a:not([href])",
    ".item-piles-grid-item-hover",".tjs-toggle-label","[role=tab]","[role=option]",
    ".svelte-select .item",".svelte-select .indicator",".fa-chevron-down",".fa-chevron-right"
  ].join(",");
  const vaultCell=n=>n.matches(".item-piles-grid-item-hover");
  function safeServiceControl(n){
    // Leave actor editing, configuration, file selection and rich content
    // outside the web surface, even if another module adds controls to them.
    return !n.closest(".window-header,.editor,.journal-entry-content,.item-description,.secret,.house-profile,.service-profile,[contenteditable=true],.prosemirror,.tox,form[data-document-class]") &&
      !n.matches('input[type=file],input[type=password],input[type=hidden],[data-action="configure-pile"],[data-action="open-sheet"]') &&
      !n.querySelector("i.fa-cog, i.fa-gear");
  }
  function kind(app,root){
    if(!visible(root) || root.querySelector('input[type="password"]'))return;
    if(app.id===directoryId&&root.querySelector(".directory [data-panel=Actions]"))return "directory";
    if(!before || before.has(app))return;
    if(gm && app.id?.startsWith("universal-merchant-qol-") && app.actor?.isOwner &&
      game.settings.get(moduleId,"enableUniversalMerchant") && root.querySelector(".catalog"))return "merchant";
    if(root.querySelector("[data-transfer-selection]"))return "transfer";
    if(itemPreview && (app.document?.documentName==="Item"||app.item?.documentName==="Item"))return "item";
    if(app.publicTradeId && app.store?.isUserParticipant && app.store.leftTraderUser===game.user &&
      app.store.leftTraderActor?.isOwner && root.matches(".item-piles-trading-sheet"))return "trade";
    const tradeTitle=game.i18n.localize("ITEM-PILES.Trade.Title");
    const title=text(root.querySelector(".window-title")?.textContent || app.title);
    if(title===tradeTitle && app.constructor.name==="TJSDialog" && dir?.requesting)return "warning";
    if(title===tradeTitle && dir?.requesting && root.querySelector(".dialog-buttons button") &&
       text(root.querySelector(".dialog-buttons button").innerText)===game.i18n.localize("ITEM-PILES.Trade.OngoingRequest.Label"))return "outgoing";
    if(app.id?.startsWith("item-pile-drop-currency-") &&
      title===game.i18n.localize("ITEM-PILES.Trade.AddCurrency.Title") &&
      apps().some(a=>a.publicTradeId && a.store?.leftTraderUser===game.user))return "currency";
    if((app.tradeId && app.svelte?.applicationShell?.tradingUser) || (app.constructor.name==="TradePromptDialog" && root.querySelector(".trade-dialog")))return "invite";
    if(family(app) && (gm || !app.id.startsWith("bank-management-qol-")))return "service";
    if(serviceDialog(app,root))return "serviceDialog";
  }
  function windows() {
    return apps().flatMap(app=>{
      const root=element(app),type=kind(app,root);
      if(!type || app.minimized || app._minimized)return [];
      return [{app,root,type,z:(root.matches(":modal")?1e7:0)+(Number.parseFloat(getComputedStyle(root).zIndex)||0)}];
    }).sort((a,b)=>a.z-b.z);
  }
  async function wait(fn) {
    for(let n=0;n<75;n++){const val=fn();if(val)return val;await pause(80)}
  }
  async function open(s){
    if(!before)before=new Set(apps().filter(a=>visible(element(a)) && !a.tradeId && !a.publicTradeId));
    if(!dir?.rendered){
      const trigger=document.querySelector("."+moduleId+"-request-trade");
      if(!trigger || trigger.disabled)return "disabled";
      trigger.click();
      dir=await wait(()=>windows().find(w=>w.type==="directory")?.app);
    }
    if(!dir)return "disabled";
    if(dir.minimized||dir._minimized)await dir.maximize();
    if(s.merchant){
      if(!gm || !game.settings.get(moduleId,"enableUniversalMerchant"))return "request";
      const u=game.users.get(s.player);
      if(!u||![1,2].includes(u.role)||u.character?.id!==s.actor ||
         !u.character.testUserPermission(u,"OWNER")||!u.character.isOwner)return "changed";
      const id=u.character.uuid;
      const root=element(dir);
      for(const field of root.querySelectorAll('[data-panel="ActAs"] input[type=search]')){
        field.value="";field.dispatchEvent(new Event("input",{bubbles:true}));
      }
      const source=await wait(()=>[...root.querySelectorAll("button[data-kind=source]")].find(b=>b.dataset.id===id));
      if(!source || !dir.canSelect())return "changed";
      source.click();await pause(50);
      if(![...element(dir).querySelectorAll('button[data-kind=source][aria-pressed=true]')].some(b=>b.dataset.id===id))return "changed";
      const start=element(dir).querySelector("[data-action=universal-merchant]");
      if(!start||start.disabled)return "disabled";
      start.click();
      if(!await wait(()=>windows().some(w=>w.type==="merchant" && w.app.actor===u.character)))return "changed";
      await wait(()=>windows().find(w=>w.type==="merchant")?.root.querySelector(".catalog input[type=search]:enabled"));
    }
  }
  function clip(node,root,box){
    const r=node.getBoundingClientRect();
    let x=r.left,y=r.top,right=r.right,bottom=r.bottom;
    for(let el=node.parentElement;el;el=el.parentElement){
      if(el===root||/hidden|scroll|auto|clip/.test(getComputedStyle(el).overflow)){
        const rect=el.getBoundingClientRect();
        x=Math.max(x,rect.left);y=Math.max(y,rect.top);right=Math.min(right,rect.right);bottom=Math.min(bottom,rect.bottom);
      }
      if(el===root)break;
    }
    if(right-x<3||bottom-y<3)return;
    return [x-box.x,y-box.y,right-x,bottom-y].map(Math.round);
  }
  function stamp(n) {
    return [n.dataset.id,n.dataset.action,n.getAttribute("title"),text(n.textContent),n.value,n.checked,n.disabled,n.getAttribute("aria-pressed")].join("|");
  }
  const eligible=(n,r)=>n.isConnected && r.contains(n) && !n.closest('[inert],[hidden],[aria-disabled=true],.window-header,a[href],.editor-content,.editor,.description,.enriched') &&
    !n.matches(":disabled") && getComputedStyle(n).visibility==="visible";
  function snapshot(){
    if(!valid()||!enabled())return {error:"session"};
    const w=windows().at(-1);
    if(!w){frame=null;choices.clear();return {closed:true}}
    const {app,root,type}=w;
    const rect=root.getBoundingClientRect();
    if(rect.width<80||rect.height<60||rect.width>1400||rect.height>1300)return {error:"qol"};
    frame={...w,key:crypto.randomUUID(),disabled:root.querySelectorAll(":disabled").length};
    choices.clear();
    const controls=[];
    const directory=type==="directory"?directoryRows(root):undefined;
    const parent=type==="serviceDialog"?serviceDialogs.get(app):app;
    let service=family(parent);
    if(service==="Loot" && parent.actor?.getFlag?.("item-piles","data")?.type==="merchant-qol")service="Merchants";
    const tabs=type==="service"?navigation(root,service):[];
    const status=protection();
    frame.status=JSON.stringify(status);
    frame.actor=picked();
    const put=(n,mode,bounds,attrs={})=>{
      const id=crypto.randomUUID();
      choices.set(id,{n,mode,stamp:stamp(n)});
      controls.push({id,mode,bounds,...attrs});
    };
    for(const n of root.querySelectorAll("*")){
      if(n.scrollHeight>n.clientHeight+3 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)){
        const bounds=clip(n,root,rect);
        if(bounds)put(n,"scroll",bounds,{up:n.scrollTop>0,down:n.scrollTop+n.clientHeight<n.scrollHeight-1});
      }
    }
    // Item Piles expects a native drop from the character sheet. Map only
    // owned, currently embedded items to this exact trade, never client UUIDs.
    const inventory=[];
    const target=dropTarget(w);
    if(target){
      const {actor,zone}=target;
      if(zone)for(const item of actor.items){
        if(!item.isOwner || item.parent!==actor || !item.name)continue;
        const id=crypto.randomUUID();
        choices.set(id,{item,actor,zone,action:target.action,mode:"offer",revision:item._stats?.modifiedTime});
        inventory.push({id,name:text(item.name),type:text(item.type)});
      }
    }
    const selector=type==="item"?'[data-tab][data-action="tab"],nav.tabs [data-tab]':
      'button,select,input,[role=button],summary,[data-action],.item-piles-actor-container,[draggable=true],a.item-piles-add-currency,a.item-piles-gm-add-currency,a.item-piles-clickable-green,a.item-piles-clickable-red';
    const inService=type==="service"||type==="serviceDialog";
    for (const n of root.querySelectorAll(inService?selector+","+serviceSelector:selector)){
      if(inService && (!safeServiceControl(n)||n.matches("select[data-qol-view],.pile-body > .tabs > .tab")))continue;
      if(inService && n.matches(".item-row") && !n.closest(".item-list-entry"))continue;
      if(inService && vaultCell(n) && (service!=="Vaults" || !gridAccess(app)?.canWithdrawItems))continue;
      if(inService && n.closest("a:not([href])") && !n.matches("a,input,button,select"))continue;
      if(!eligible(n,root))continue;
      if(!gm && (n.dataset.action==="universal-merchant" || n.matches(".item-piles-gm-add-currency")))continue;
      if(n.parentElement.closest('button,[role=button]') && !n.matches('input,select'))continue;
      const bounds=clip(n,root,rect);
      if(!bounds)continue;
      const label=text(n.getAttribute("aria-label")||n.getAttribute("data-tooltip")||n.innerText||n.placeholder||n.title||n.parentElement?.innerText||n.dataset.action||n.type);
      const extras={label,action:text(n.dataset.action||n.dataset.kind,55)};
      if(n.matches('select')){
        put(n,"select",bounds,{...extras,options:[...n.options].map(o=>[text(o.text),o.disabled]),index:n.selectedIndex});
      }else if(n.matches('input[type=search],input[type=number],input[type=text],input:not([type])')){
        if(n.readOnly||n.autocomplete==="current-password")continue;
        put(n,"field",bounds,{...extras,value:n.value.slice(0,200),field:n.type});
      }else if(!n.matches("input")||n.matches('input[type=checkbox],input[type=radio],input[type=submit]')){
        put(n,"click",bounds,{...extras,double:n.matches(".tile"),withdraw:inService && vaultCell(n),context:n.dataset.kind==="pile",
          checked:n.getAttribute("aria-pressed")||undefined,finalize:type==="trade" && n.matches("button")});
      }
    }
    return {key:frame.key,kind:type,gm,controls,inventory,directory,service,status,tabs,bagAction:target?.action,width:rect.width,height:rect.height,
      title:text(root.querySelector(".window-title")?.textContent||app.title),canBack:type!=="directory"};
  }
  function current(c){
    if(c.mode==="offer")return c.zone.isConnected && c.actor?.isOwner && c.item?.isOwner &&
      c.actor.items.get(c.item.id)===c.item && c.item._stats?.modifiedTime===c.revision;
    return c.n.isConnected && stamp(c.n)===c.stamp;
  }
  async function dismiss(w){
    if(w.type==="outgoing"){
      const button=w.root.querySelector(".dialog-buttons button");
      if(button){button.click();await pause(150);return}
    }
    await w.app.close({submit:false});
  }
  function same(w){
    return w && frame && w.root===frame.root && frame.app===w.app && frame.type===w.type;
  }
  async function step(s){
    if(!valid())return {error:"session"};
    if(s.op==="close"){
      // Back out of our own dialogs only. Never submit a form on close.
      frame=null;choices.clear();
      if(before)for(const w of windows().reverse())await dismiss(w);
      before=dir=pendingService=null;itemPreview=false;
      return {closed:true};
    }
    if(!enabled())return {error:"disabled"};
    if(s.op==="open"){
      const error=await open(s);
      if(error)return {error};
    }else{
      if(!dir || !frame || s.key!==frame.key)return {error:"changed"};
      const w=windows().at(-1);
      if(s.op==="poll"){
        if(same(w) && frame.status===JSON.stringify(protection()) && frame.actor===picked() && frame.text===w.root.innerText && frame.disabled===w.root.querySelectorAll(":disabled").length &&
          [...choices.values()].every(current))return {same:true};
        return snapshot();
      }
      if(!same(w))return {error:"changed"};
      const {app,root,type}=w;
      if(s.op==="back"){
        if(type==="directory")return {error:"request"};
        choices.clear();frame=null;
        await dismiss(w);
        itemPreview=false;
      }else{
        const control=choices.get(s.id);
        if(!control || !current(control))return {error:"changed"};
        if((type==="service"||type==="serviceDialog") &&
           (frame.actor!==picked() || frame.status!==JSON.stringify(protection())))return {error:"changed"};
        // An updated price, quantity or confirmation must be shown again.
        if(type==="serviceDialog" && s.op==="click" && (frame.text!==root.innerText ||
           ![...choices.values()].every(current)))return {error:"changed"};
        if(control.mode==="nav"){
          const {n,option,index}=control;
          if(type!=="service" || s.op!=="visit" || !root.contains(n) || !n.getClientRects().length ||
             n.closest("[hidden],[inert],[aria-hidden=true]") || n.matches(":disabled") ||
             getComputedStyle(n).visibility!=="visible")return {error:"changed"};
          if(option && (option.disabled || n.options[index]!==option || option.value!==control.value))return {error:"changed"};
          choices.clear();frame=null;
          if(option){
            n.selectedIndex=index;
            n.dispatchEvent(new Event("change",{bubbles:true}));
          }else n.click();
          await pause(330);
          return snapshot();
        }
        if(control.mode==="visit"){
          const {n,group,source,actor}=control;
          if(type!=="directory" || s.op!=="visit" || !eligible(n,root) ||
             group!==n.closest("[data-panel]")?.dataset.panel || actor!==picked() ||
             !n.getClientRects().length || (actor && !actorFor(actor)))return {error:"changed"};
          // Use the very same gesture as Request Trade. Its own handlers
          // resolve distance, time, publication, actor access and service rules.
          choices.clear();frame=null;
          n.scrollIntoView({block:"nearest",inline:"nearest"});
          if(source)n.click();
          else n.dispatchEvent(new MouseEvent("dblclick",{view:window,detail:2,bubbles:true,cancelable:true}));
          await pause(source?200:430);
          if(!source)await wait(()=>windows().some(x=>x.type==="service") || !dir?.starting);
          const fresh=snapshot();
          if(!source && fresh.kind==="directory")fresh.unavailable=true;
          return fresh;
        }
        if(type==="trade" && (frame.text!==root.innerText || ![...choices.values()].every(current)))return {error:"changed"};
        if(control.mode==="offer"){
          const target=dropTarget(w);
          if(!target || s.op!=="offer" || target.actor!==control.actor || target.zone!==control.zone ||
             target.action!==control.action || !root.contains(control.zone) ||
             control.item.parent!==control.actor)return {error:"changed"};
          choices.clear();frame=null;
          expectDialog(w);
          const data=control.item.toDragData();
          if(target.action==="deposit"){
            // Item Piles may await the native quantity chooser. The browser
            // must remain free to answer it. No blind retries on timeouts.
            void Promise.resolve(app.onDropData(data)).catch(()=>ui.notifications.warn("Item Piles"));
          }else{
            const dt=new DataTransfer();
            dt.setData("text/plain",JSON.stringify(data));
            control.zone.dispatchEvent(new DragEvent("drop",{dataTransfer:dt,bubbles:true,cancelable:true}));
          }
          await pause(450);
          return snapshot();
        }
        if(!eligible(control.n,root) ||
           !clip(control.n,root,root.getBoundingClientRect()))return {error:"changed"};
        const {n,mode}=control;
        const service=type==="service"||type==="serviceDialog";
        if(service && mode!=="scroll" && !safeServiceControl(n))return {error:"changed"};
        if(s.op!==mode)return {error:"request"};
        if(service && mode==="click")expectDialog(w);
        // One frame can authorize one action. No duplicate submission on retry.
        choices.clear(); frame=null;
        if(mode==="scroll"){
          if(!Number.isFinite(s.delta))return {error:"request"};
          n.scrollBy({top:Math.max(-900,Math.min(900,s.delta)),behavior:"instant"});
        }else if(mode==="field"){
          if(typeof s.value!=="string"||s.value.length>200||/[\0\r\n]/.test(s.value))return {error:"request"};
          n.focus();n.value=s.value;
          n.dispatchEvent(new Event("input",{bubbles:true}));
          n.dispatchEvent(new Event("change",{bubbles:true}));
          if(service)n.blur();
          if(n.type==="search")await pause(240);
        }else if(mode==="select"){
          if(!Number.isInteger(s.index)||!n.options[s.index]||n.options[s.index].disabled)return {error:"request"};
          n.selectedIndex=s.index;
          n.dispatchEvent(new Event("input",{bubbles:true}));
          n.dispatchEvent(new Event("change",{bubbles:true}));
        }else if(mode==="click"){
          if(service && vaultCell(n)){
            if(s.intent!=="withdraw" || !game.users?.activeGM || family(app)!=="Vaults" ||
               !app.recipient?.isOwner || app.recipient!==actorFor(picked()) ||
               !gridAccess(app)?.canWithdrawItems)return {error:"changed"};
            n.dispatchEvent(new MouseEvent("dblclick",{view:window,detail:2,bubbles:true,cancelable:true}));
          }else if(s.intent==="double" && n.matches(".tile")){
            n.dispatchEvent(new MouseEvent("dblclick",{view:window,detail:2,bubbles:true,cancelable:true}));
          }else if(s.intent==="context" && n.dataset.kind==="pile"){
            n.dispatchEvent(new MouseEvent("contextmenu",{view:window,button:2,bubbles:true,cancelable:true}));
          }else if(!s.intent){
            if(n.dataset.action==="universal-merchant"&&!gm)return {error:"request"};
            const show=type==="merchant" && n.closest(".preview");
            if(service && n.matches(".item-piles-clickable-link, .item-piles-clickable"))itemPreview=true;
            if(show)itemPreview=true;
            n.click();
            if(show)await wait(()=>windows().some(w=>w.type==="item"));
            if(n.dataset.action==="universal-merchant")await wait(()=>windows().some(w=>w.type==="merchant"));
            if(type==="merchant"||n.dataset.action==="universal-merchant"){
              await pause(120);
              await wait(()=>!windows().some(w=>w.type==="merchant" &&
                w.root.querySelector('.catalog[aria-busy=true],.catalog input[type=search]:disabled')));
            }
          }else return {error:"request"};
        }else return {error:"request"};
      }
    }
    await pause(s.op==="click"?450:240);
    if(dir?.minimized || dir?._minimized){
      if(!windows().length)await dir.maximize();
    }
    return snapshot();
  }
  function capture(){
    const w=windows().at(-1);
    if(!valid() || !enabled() || !same(w) ||
        frame.disabled!==w.root.querySelectorAll(":disabled").length ||
        ![...choices.values()].every(current))return null;
    frame.text=w.root.innerText;
    w.root.setAttribute(mark,"");
    return w.root;
  }
  return {step,capture,valid,snapshot};
}

export function createTradeWindow(page,identity){
  let state;
  async function run(selection){
    if(!state){
      if(selection.op!=="open")return selection.op==="close"?{closed:true}:{error:"changed"};
      state=await page.evaluateHandle(nativeSession,identity);
    }
    let result=await state.evaluate((s,data)=>s.step(data),selection);
    if(result.closed){
      await state.dispose();state=null;
    }
    // A native dialog can replace the source window while animations settle.
    // Retry only the read, never the action which caused the transition.
    for(let i=0;i<3;i++){
      if(i){
        await page.waitForTimeout(280);
        result=await state.evaluate(s=>s.snapshot());
      }
      if(!result.key){
        if(i && result.closed){await state.dispose();state=null}
        return result;
      }
      const root=await state.evaluateHandle(s=>s.capture());
      try {
        const node=root.asElement();
        if(!node)continue;
        // Clip to the authorized app and suppress surrounding canvas, chat and other windows.
        const photo=await node.screenshot({
          type:"png",timeout:6000,animations:"disabled",caret:"hide",scale:"css",
          style:"body *:not([data-companion-trade]):not([data-companion-trade] *){visibility:hidden!important} [data-companion-trade]{visibility:visible!important}"
        });
        if(!await state.evaluate((s,n)=>s.valid() && s.capture()===n,root))continue;
        return {...result,picture:photo.toString("base64")};
      }catch(error){if(i===2)throw error}finally{
        await root.evaluate(n=>n?.removeAttribute("data-companion-trade")).catch(()=>{});
        await root.dispose();
      }
    }
    return {error:"changed"};
  }
  return {run};
}
