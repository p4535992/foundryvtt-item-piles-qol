// The list is a projection of Request Trade QOL. Entries never carry document IDs.
const services=[
  ["Merchants","Mercanti","Merchants","Compra e vendi ai prezzi del mercante.","Buy and sell at the merchant’s prices.","M3 10l2-6h14l2 6M5 13v7h14v-7M10 20v-6h4v6M3 10q2 5 6 0 3 5 6 0 4 5 6 0"],
  ["Vaults","Depositi","Vaults","Deposita o preleva oggetti e monete.","Deposit or withdraw items and coins.","M3 4h18v16H3z M6 7v3m0 4v3M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 8v8m-4-4h8"],
  ["Banks","Banche","Banks","Accedi agli sportelli e ai tuoi conti.","Visit a teller or access your accounts.","M2 9l10-6 10 6H2zm3 3v6m5-6v6m4-6v6m5-6v6M3 21h18"],
  ["Auctions","Aste","Auctions","Fai offerte, metti in vendita e ritira le vincite.","Bid, list items and collect winnings.","M8 3l8 8-5 5-8-8zM13 8l8 8m-17 4h11"],
  ["GroupInventories","Quartiermastro","Quartermaster","Gestisci le scorte del gruppo.","Manage the party’s shared supplies.","M3 8l9-5 9 5-9 5z M3 8v9l9 5 9-5V8m-9 5v9M7 6l9 5v4"],
  ["Composters","Compostaggio","Composter","Scegli cosa convertire e controlla il ricavo.","Choose items to recycle and check the return.","M4 16Q2 5 20 3q1 17-13 15L3 22m4-4 9-10"],
  ["Appraisers","Periti","Appraisers","Richiedi una valutazione.","Request an appraisal.","M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0M15 15l6 6"],
  ["Workbenches","Officine","Workbenches","Consulta materiali e lavorazioni.","Review materials and crafting jobs.","M3 21l11-11a6 6 0 0 1 7-7l-4 4 1 3 3 1a6 6 0 0 1-7 3L6 21z"],
  ["Enchanters","Incantatori","Enchanters","Consulta gli incantamenti disponibili.","Browse available enchantments.","M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"],
  ["Loot","Bottino e contenitori","Loot and containers","Apri i contenitori raggiungibili.","Open containers within reach.","M3 12V8q0-4 4-4h10q4 0 4 4v4M3 12h18v8H3z M10 10h4v5h-4z"]
];

export function bindServices({$,el,t,send}){
  let overview=false,frame;
  const originalHelp=$("qolHelp").textContent;
  const panel=$("svcList"),search=$("svcSearch");
  const normalize=s=>s.toLocaleLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
  function entry(row,source){
    const button=el("button",row.label||"—","svcChoice");
    button.type="button";
    button.disabled=Boolean(row.disabled);
    if(source)button.setAttribute("aria-pressed",String(row.selected));
    if(row.disabled)button.append(el("small",t("Non raggiungibile","Out of reach")));
    else if(!source)button.append(el("span","›"));
    button.onclick=()=>send("visit",{id:row.id});
    return button;
  }
  function icon(path){
    const ns="http://www.w3.org/2000/svg";
    const svg=document.createElementNS(ns,"svg"),line=document.createElementNS(ns,"path");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");line.setAttribute("d",path);
    svg.append(line);return svg;
  }
  function list(){
    if(!frame?.directory)return;
    const rows=frame.directory;
    const available=rows.filter(r=>r.group!=="actors"&&!r.disabled).length;
    const term=normalize(search.value.trim());
    const groups=[];
    for(const [key,it,en,helpIT,helpEN,path] of services){
      const name=t(it,en);
      const candidates=rows.filter(x=>x.group===key);
      const hits=candidates.filter(r=>normalize(name+" "+it+" "+en+" "+r.label).includes(term));
      if(term && !hits.length && !normalize(it+" "+en).includes(term))continue;
      const card=el("section",null,"svcGroup");
      const heading=el("h3");
      const count=hits.filter(r=>!r.disabled).length;
      card.classList.toggle("empty",!hits.length);
      heading.append(icon(path),el("span",name),el("small",String(count)));
      card.append(heading,el("p",t(helpIT,helpEN)));
      if(hits.length)card.append(...hits.map(row=>entry(row,false)));
      else card.append(el("small",t("Non disponibile nella scena","Unavailable in this scene")));
      groups.push({card,rank:count?2:hits.length?1:0});
    }
    $("svcCount").textContent=available+" "+t("disponibili","available");
    $("svcCards").replaceChildren(...groups.sort((a,b)=>b.rank-a.rank).map(g=>g.card));
    if(!groups.length)$("svcCards").append(el("p",t("Nessuna corrispondenza.","No results.")));
    $("svcInfo").hidden=available>0;
    $("svcInfo").textContent=frame.gm?
      t("Per pubblicare un servizio, configura l’attore in Item Piles e attiva la disponibilità sulla scena corrente o su tutte le scene. Puoi anche posizionarne il token sulla mappa.",
        "Configure the actor in Item Piles and publish it for this scene or for all scenes. You can also place its token on the map."):
      t("Non ci sono servizi raggiungibili. Controlla la posizione del personaggio o chiedi al GM di pubblicarli.",
        "No services in reach. Check your character’s location or ask the GM to publish one.");
  }
  function display(){
    const directory=frame?.kind==="directory" && Array.isArray(frame.directory);
    const open=overview && directory;
    $("svcModes").hidden=!directory;
    $("svcShow").setAttribute("aria-pressed",String(Boolean(open)));
    $("svcNative").setAttribute("aria-pressed",String(!open));
    panel.hidden=!open;
    $("qol").classList.toggle("svcOverview",Boolean(open));
    $("qolZoom").hidden=Boolean(open);
    $("qolTitle").textContent=open?t("Servizi del mondo","World services"):frame?.title||"Request Trade QOL";
    if(open)list();
  }
  function update(data){
    frame=data;
    const help={
      Banks:t("Apri il conto del personaggio. Le operazioni disponibili dipendono dal banchiere e dai permessi sul deposito.","Select a character’s account. Available actions depend on teller and vault permissions."),
      Auctions:t("Apri una riga per fare un’offerta. Per vendere, scegli un oggetto e premi Prepara asta. Controlla il prezzo prima di pubblicare.","Open a row to bid. To sell, choose an item and prepare a listing. Check the price before posting."),
      Vaults:t("Scegli un oggetto per depositarlo. Per prelevare, tocca la sua casella e conferma. La banca decide gli accessi.","Choose an item to deposit. Tap its cell to withdraw and confirm. Vault permissions apply."),
      Merchants:t("Scegli Acquista o Vendi nel mercante e controlla quantità e prezzo prima di confermare.","Choose Buy or Sell in the merchant window. Review quantity and price before confirming."),
      GroupInventories:t("Scegli le scorte di gruppo e usa i comandi consentiti per il personaggio.","Choose shared supplies and use the actions allowed for this character."),
      Composters:t("Scegli un oggetto e una quantità. Controlla il ricavo prima di confermare la conversione.","Choose an item and quantity. Check the payout before confirming conversion."),
      Loot:t("Apri il contenitore e scegli gli oggetti accessibili. Valgono i limiti di distanza della scena.","Open the container and choose available items. Scene distance limits apply.")
    };
    $("qolHelp").textContent=help[data.service] || (data.service?
      t("Scegli un’operazione nella finestra. Controlla i materiali e il costo prima della conferma.","Choose an action in the window. Check materials and cost before confirming."):originalHelp);
    const nav=$("svcTabs");
    nav.hidden=!data.tabs?.length;
    nav.replaceChildren(...(data.tabs||[]).map(row=>entry(row,true)));
    const state=data.status;
    const bar=$("svcState");
    bar.hidden=!state;
    bar.replaceChildren();
    if(state){
      if(state.source)bar.append(el("strong",state.source));
      bar.append(el("span",state.online?t("GM online","GM online"):t("GM assente · operazioni limitate","No GM · limited actions"),state.online?"online":"offline"));
      if(state.items!==undefined){
        const locked=state.items && state.money;
        bar.append(el("span",locked?t("Inventario e monete protetti","Inventory and coins locked"):
          state.items?t("Solo inventario protetto","Inventory only locked"):
          state.money?t("Solo monete protette","Coins only locked"):t("Protezione disattivata","Protection off"),locked?"locked":"offline"));
      }
    }
    if(data.directory){
      const actors=data.directory.filter(r=>r.group==="actors");
      $("svcActors").replaceChildren(...actors.map(row=>entry(row,true)));
      $("svcWho").hidden=!actors.length;
    }
    $("qolOffer").textContent=data.bagAction==="deposit"?t("Deposita nel Vault","Deposit in vault"):
      data.bagAction==="auction"?t("Prepara asta","Prepare listing"):t("Aggiungi all’offerta","Add to offer");
    display();
  }
  $("svcShow").onclick=()=>{overview=true;display()};
  $("svcNative").onclick=()=>{overview=false;display()};
  search.oninput=list;
  return {update,start(show){
    overview=Boolean(show);frame=null;search.value="";
    for(const id of ["svcState","svcList","svcModes","svcTabs"])$(id).hidden=true;
    for(const id of ["svcCards","svcActors","svcState","svcTabs"])$(id).replaceChildren();
    $("qol").classList.remove("svcOverview");
    $("qolZoom").hidden=false;
  }};
}
