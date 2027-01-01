// Serialized into the isolated authenticated Foundry page. Keep dependencies inside this function.
export async function rewards({world, user, action, selection, interactionId}) {
  const {game} = globalThis;
  if (!game?.ready || !game.socket?.connected || game.world.id !== world ||
      game.user?.id !== user || game.user.role !== 4) return {error:"session"};
  const api = game.itempiles?.API;
  const qol = game.modules.get("item-piles-qol");
  if (game.system.id!=="dnd5e" && action==="catalog" && qol?.api?.ready)
    return {role:"gm",world,players:[],materials:[],sceneOnly:true};
  if (game.system.id !== "dnd5e" || !api?.addCurrencies || !api?.addItems ||
      !qol?.active || !qol.api?.ready) return {error:"modules"};

  const owned = u => [1,2].includes(u.role) && u.character?.type === "character" &&
    u.character.testUserPermission(u, "OWNER");
  const loot = i => ["loot","weapon","equipment","consumable","tool","container"].includes(i?.type);
  const balance = (a,coin="gp") => Number(a.system.currency[coin]);
  const quantity = (a,m) => a.items.filter(i => loot(i) && i.type===m.type && i.name === m.name)
    .reduce((sum,i) => sum + Number(i.system.quantity),0);
  // This state lives only inside the isolated GM browser, never in the HTTP response.
  const key = Symbol.for("item-piles-qol.companion.catalog");
  const valid = n => Number.isSafeInteger(n) && n > 0 && n <= 10000;
  const target = () => {
    const u = game.users.get(selection?.player);
    return u && owned(u) && u.character.id === selection.actor && u.character.isOwner &&
      game.actors.get(selection.actor) === u.character ? u.character : null;
  };
  if (action === "heroSheet") {
    const hero = target();
    return hero ? {actor:hero.id} : {error:"changed"};
  }

  async function merchant(hero) {
    if (qol.api.getUniversalMerchant) return qol.api.getUniversalMerchant(hero);
    // 14.0.4 exposes the same catalog through the registered actor context action.
    const options = [];
    globalThis.Hooks.callAll("getActorContextOptions", {collection:game.actors}, options);
    const open = options.find(o => String(o.label).includes("UniversalMerchant"));
    const row = document.createElement("li");
    row.dataset.entryId = hero.id;
    if (!open?.visible(row)) throw Error("unavailable");
    await open.onClick(null, row);
    const app = [...foundry.applications.instances.values()].find(a =>
      a.actor === hero && a.id.startsWith("universal-merchant-qol-"));
    if (!app) throw Error("unavailable");
    try {
      const props = await app._renderHTML();
      return await props.catalog();
    } finally { await app.close(); }
  }
  const enabled = () => game.settings.get("item-piles-qol", "enableUniversalMerchant");
  const visible = r => r.pack ? game.packs.get(r.pack)?.visible : game.items.get(r.uuid.split(".").at(-1))?.visible;
  const summary = ({uuid,name,img,source,type,variant,pack}) => ({uuid,name,img,source,type,variant,pack});
  if (action === "marketList" || action === "offer") {
    const hero = target();
    if (!hero) return {error:"changed"};
    try {
      if (!enabled()) return {error:"merchant"};
      let state = globalThis[key];
      if (!state || state.hero !== hero || state.player !== selection.player || selection.refresh === true) {
        const store = await merchant(hero);
        if (target() !== hero) return {error:"changed"};
        state = globalThis[key] = {hero, player:selection.player, store};
      }
      const {store} = state;
      if (action === "marketList") {
        const {query="",source="",kind="",offset=0} = selection;
        if (![query,source,kind].every(s => typeof s === "string" && s.length <= 180) ||
            !Number.isSafeInteger(offset) || offset < 0) return {error:"request"};
        const all = store.browse("").filter(visible);
        const sources = [...new Map(all.map(r=>[r.pack || "world", r.source]))];
        const kinds = [...new Set(all.map(r=>r.type))].sort();
        const hits = (query.trim() ? store.browse(query).filter(visible) : all).filter(r =>
          (!source || (r.pack || "world") === source) && (!kind || r.type === kind));
        return {sources,kinds,skipped:store.skipped, total:hits.length, rows:hits.slice(offset,offset+40).map(summary)};
      }
      state.order = null;
      const {amount,uuid} = selection;
      if (!valid(amount) || typeof uuid !== "string" || !store.browse("").some(r=>r.uuid===uuid && visible(r)))
        return {error:"changed"};
      const item = await store.inspect(uuid);
      if (target() !== hero || (!item.stackable && amount !== 1)) return {error:"changed"};
      const quote = item.quote(amount);
      const offer = globalThis.crypto.randomUUID();
      state.order = {offer,amount,quote,name:item.name,expires:Date.now()+120000};
      return {...summary(item),description:String(item.description || "").slice(0,8000),amount,
        stackable:item.stackable,price:quote.label,canBuy:typeof quote.buy === "function",offer};
    } catch { return {error:action==="offer"?"changed":"merchant"}; }
  }

  let receipt;
  if (action === "grant" && selection.offer !== undefined) {
    const hero = target(), state = globalThis[key];
    const {amount,mode,offer,player} = selection;
    if (!hero || !state || state.hero !== hero || state.player !== player || !enabled()) return {error:"changed"};
    const order = state.order;
    state.order = null;
    if (!order || order.expires <= Date.now() || order.offer !== offer || order.amount !== amount ||
        !["give","buy"].includes(mode) || typeof order.quote[mode] !== "function") return {error:"changed"};
    try {
      // QOL rechecks the item, version, price and funds at commit.
      await order.quote[mode]();
      receipt = {actor:hero.name,material:order.name,amount,mode};
    } catch { return {error:"uncertain"}; }
  } else if (action === "grant") {
    const {player,actor,material,amount,currency="gp"} = selection;
    if(!["gp","sp","cp","ep","pp"].includes(currency)) return {error:"request"};
    const u = game.users.get(player);
    if (!u || !owned(u) || u.character.id !== actor || !Number.isSafeInteger(amount) ||
        amount < 1 || amount > 10000) return {error:"changed"};
    const a = u.character;
    const item = material === null ? null : game.items.get(material);
    if (material !== null && !loot(item)) return {error:"changed"};
    const count = () => item ? quantity(a,item) : balance(a,currency);
    const before = count();
    if (!Number.isSafeInteger(before) || !Number.isSafeInteger(before + amount)) return {error:"changed"};
    try {
      if (item) {
        const copy = item.toObject();
        delete copy._id;
        copy.system.quantity = amount;
        await api.addItems(a,[{item:copy,quantity:amount}],{interactionId,removeExistingActorItems:false});
      } else {
        await api.addCurrencies(a,amount+" "+currency,{interactionId});
      }
      if (count() !== before + amount) return {error:"uncertain"};
      receipt = {actor:a.name,material:item?.name ?? (currency==="gp"?null:currency),amount,total:count()};
    } catch {
      return {error:"uncertain"};
    }
  } else if (action !== "catalog") return {error:"request"};
  if (action === "catalog") delete globalThis[key];
  return {
    role:"gm", world, receipt,
    players:game.users.filter(owned).map(u=>{
      const a=u.character, hp=a.system.attributes?.hp;
      return {player:u.id,name:u.name,actor:a.id,character:a.name,img:a.img,active:u.active,
        hp:hp && {value:hp.value,max:hp.max},gold:balance(a),
        coins:Object.fromEntries(["pp","gp","ep","sp","cp"].map(c=>[c,balance(a,c)||0])),
        inventory:a.items.filter(loot).map(i=>({id:i.id,name:i.name,type:i.type,img:i.img,
          qty:i.system.quantity??1,equipped:Boolean(i.system.equipped),container:i.system.container}))
          .sort((x,y)=>x.name.localeCompare(y.name))};
    }),
    materials:game.items.filter(loot).map(i=>({id:i.id,name:i.name})).sort((a,b)=>a.name.localeCompare(b.name))
  };
}

