// Playwright runs this function in the authenticated Foundry player page.
// Keep it self-contained. No document, formula or executable code comes from HTTP.
export async function market({ world, user, action, selection, expected, interactionId }) {
  const { game, foundry, Hooks } = globalThis;
  const moduleId = "item-piles-qol";
  const api = game?.itempiles?.API;
  if (
    !game?.ready ||
    !game.socket?.connected ||
    game.world.id !== world ||
    game.user?.id !== user ||
    ![1, 2].includes(game.user.role)
  )
    return { error: "session" };
  if (!api || !game.modules.get(moduleId)?.api?.ready) return { error: "modules" };
  if (!game.settings.get(moduleId, "enableTransfers") || !game.settings.get(moduleId, "enableTradeDirectory"))
    return { error: "disabled" };

  // Match QoL's public service profile inside the standalone Foundry page.
  // Use inert markup only to extract text. Do not enrich links, rolls or embedded documents.
  function publicText(html) {
    if (typeof html !== "string" || !html.trim()) return;
    let text = html;
    if (html.includes("<") || html.includes("&")) {
      const template = globalThis.document.createElement("template");
      template.innerHTML = html;
      const body = template.content;
      for (const node of body.querySelectorAll(
        'script,style,template,iframe,object,embed,[hidden],[aria-hidden="true"],.secret,.gm-only,[data-visibility]:not([data-visibility="all"])',
      ))
        node.remove();
      for (const node of body.querySelectorAll("br,p,li,div,h1,h2,h3,h4,tr")) node.after("\n");
      text = body.textContent;
    }
    return (
      text
        .replace(/@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, "$1")
        .replace(/\[\[[\s\S]*?\]\](?:\{([^}]*)\})?/g, "$1")
        .replace(/[ \t]+/g, " ")
        .replace(/\s*\n\s*/g, "\n")
        .trim() || undefined
    );
  }
  function serviceProfile(a) {
    const data = a.getFlag("item-piles", "data");
    return {
      ...reference(a),
      img: data?.merchantImage || a.img,
      description: publicText(data?.description),
      open: open(a),
      type: api.getActorFlagData(a).type,
    };
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  const reference = ({ id, name, img }) => ({ id, name, img });
  const actors = Array.from(game.actors).filter((a) => !a.pack && !a.isToken && game.actors.get(a.id) === a);
  const owned = actors
    .filter((a) => a.isOwner && !a.flags?.["beavers-party-stash"]?.stash && !api.isValidItemPile(a))
    .sort(byName);
  const listing = action === "catalog";
  const actor =
    owned.find((a) => a.id === selection.actor) ??
    (listing && (owned.find((a) => a === game.user.character) ?? owned[0]));
  if (action === "sheet") return actor ? { ok: true } : { error: "changed" };
  function visibleVault(vault, flags) {
    if (!actor || !api.isItemPileVault?.(vault)) return false;
    const link = vault.flags?.[moduleId]?.bankVault ?? vault.flags?.item_piles_bankers;
    if (link) {
      if (link.vaultUserId !== game.user.id) return false;
      const bank = link.bankerUuid
        ? actors.find((a) => a.uuid === link.bankerUuid)
        : game.actors.get(link.bankerActorId);
      if (
        !bank ||
        !api.isValidItemPile(bank) ||
        !["banker", "banker-qol"].includes(api.getActorFlagData(bank).type) ||
        !open(bank)
      )
        return false;
    }
    return (
      vault.isOwner ||
      flags.restrictVaultAccess === false ||
      flags.vaultAccess?.some((g) => g.uuid && (g.uuid === actor.uuid || g.uuid === game.user.uuid) && g.view !== false)
    );
  }
  const published = actors
    .filter((a) => {
      if (a.getFlag(moduleId, "availableOnAllScenes") !== true || !api.isValidItemPile(a)) return false;
      const flags = api.getActorFlagData(a);
      return flags.type === "merchant" || (flags.type === "vault" && visibleVault(a, flags));
    })
    .sort(byName);
  function open(shop) {
    const { openTimes, type } = api.getActorFlagData(shop);
    // Independent vaults have no timetable. Linked vaults already passed their bank's check.
    if (type === "vault") return true;
    // A native automatic calendar that cannot be checked here must fail closed.
    if (openTimes?.status === "closed" || (openTimes?.enabled && openTimes.status === "auto")) return false;
    return Hooks.call(moduleId + ".closingTimeCheck", shop, type, game.user, false) !== false;
  }
  const gm = Boolean(game.users.activeGM);
  const shop = published.find((a) => a.id === selection.shop);
  const data = shop && api.getActorFlagData(shop);
  const vault = data?.type === "vault";
  if (!listing && vault) return { error: "changed" };
  const selling = selection.direction === "sell";
  const allowed = actor && shop && open(shop) && !(selling && data.purchaseOnly);
  if (!listing && (!allowed || !gm)) return { error: gm ? "changed" : "gm" };
  const [seller, buyer] = selling ? [actor, shop] : [shop, actor];
  const get = foundry.utils.getProperty;
  function accepts(item) {
    // Match Item Piles required properties on a merchant buying from a player.
    return (data.requiredItemProperties || []).every(({ path, filters }) => {
      const value = get(item, path.trim());
      const values = Array.isArray(value) ? value : [value];
      return (Array.isArray(filters) ? filters : filters.split(",")).some((option) =>
        values.some(
          (v) =>
            v != null &&
            (typeof v === "number"
              ? v === Number(option)
              : typeof v === "boolean"
                ? String(v) === String(option).trim().toLowerCase()
                : v === String(option).trim()),
        ),
      );
    });
  }
  function visibleItem(item, owner) {
    const flags = item.getFlag("item-piles", "item") ?? {};
    const system = item.system;
    return (
      item.parent === owner &&
      owner.items.get(item.id) === item &&
      !flags.hidden &&
      !flags.isService &&
      !item.getFlag(moduleId, "pending") &&
      !item.flags?.["beavers-party-stash"]?.carrier &&
      item.flags?.["dh-unidentified"]?.identified !== false &&
      item.isIdentified !== false &&
      system?.identified !== false &&
      !["unidentified", "misidentified"].includes(system?.identification?.status ?? item.identificationStatus)
    );
  }
  function countOf(item) {
    return api.ITEM_QUANTITY_ATTRIBUTE && foundry.utils.hasProperty(item, api.ITEM_QUANTITY_ATTRIBUTE)
      ? api.getItemQuantity(item)
      : 1;
  }
  function inventory(owner) {
    if (!owner) return [];
    const rows = [];
    for (const item of api.getActorItems(owner)) {
      if (
        !visibleItem(item, owner) ||
        (owner === shop && data.vaultExpansion && item.getFlag("item-piles", "item")?.vaultExpander)
      )
        continue;
      const count = countOf(item);
      if (!Number.isFinite(count) || count <= 0) continue;
      const key = globalThis.CONFIG?.Item?.typeLabels?.[item.type];
      rows.push({
        ...reference(item),
        type: item.type,
        label: key ? game.i18n.localize(key) : item.type,
        stock: count,
      });
    }
    return rows.sort(byName);
  }
  function offer(item, quantity) {
    const flags = item.getFlag("item-piles", "item") ?? {};
    const system = item.system;
    if (
      !visibleItem(item, seller) ||
      system?.container ||
      system?.containerId ||
      item.type === "container" ||
      item.type === "backpack" ||
      (selling ? flags.cantBeSoldToMerchants || !accepts(item) : flags.notForSale)
    )
      return;
    if (api.QUANTITY_FOR_PRICE_ATTRIBUTE && (get(item, api.QUANTITY_FOR_PRICE_ATTRIBUTE) ?? 1) !== 1) return;
    const count = countOf(item);
    if (!Number.isSafeInteger(count) || count < 1) return;
    const infinite =
      !selling &&
      (flags.infiniteQuantity === "yes" ||
        ((flags.infiniteQuantity ?? "default") === "default" && data.infiniteQuantity));
    const show =
      selling ||
      data.displayQuantity === "alwaysyes" ||
      (data.displayQuantity !== "alwaysno" &&
        (flags.displayQuantity === "yes" ||
          ((flags.displayQuantity ?? "default") === "default" && data.displayQuantity === "yes")));
    const price = api.getPricesForItem(item, { seller, buyer, quantity })?.[0];
    if (
      !price?.priceString ||
      !Number.isFinite(price.baseCost) ||
      price.baseCost <= 0 ||
      !price.prices.length ||
      price.prices.some((p) => p.secondary)
    )
      return;
    const limit = Math.min(999, price.maxQuantity, infinite ? Infinity : count);
    if (!Number.isSafeInteger(limit) || limit < 0) return;
    const row = {
      ...reference(item),
      type: item.type,
      price: price.priceString,
      stock: show ? (infinite ? "∞" : count) : null,
      // Never publish the exact hidden stock through the quantity control.
      max: show ? limit : Math.min(999, price.maxQuantity),
    };
    return { row, limit, unit: price.baseCost, revision: item._stats?.modifiedTime };
  }
  const goods = allowed && !vault ? api.getActorItems(seller) : [];
  if (listing) {
    const funds = (owner) =>
      owner
        ? api
            .getActorCurrencies(owner, { secondary: false, includeHolders: true })
            .filter((c) => c.quantity > 0)
            .map((c) =>
              c.abbreviation?.includes("{#}") ? c.abbreviation.replace("{#}", c.quantity) : c.quantity + " " + c.name,
            )
        : [];
    const contents = inventory(actor);
    const carried = new Map();
    const itemKey = (item) => JSON.stringify([item.name, item.type]);
    for (const row of contents) carried.set(itemKey(row), (carried.get(itemKey(row)) ?? 0) + row.stock);
    const items = vault && allowed ? inventory(shop) : [];
    for (const item of goods) {
      // One incompatible item must not expose its data or block the whole shop.
      try {
        const result = offer(item, 1);
        if (result) items.push({ ...result.row, carried: carried.get(itemKey(item)) ?? 0 });
      } catch {
        continue;
      }
    }
    return {
      world: game.world.title,
      system: game.system?.title ?? game.system?.id,
      contents,
      vaultFunds: vault && allowed ? funds(shop) : [],
      player: game.user.name,
      gm,
      actors: owned.map(reference),
      actor: actor?.id,
      shops: published.map(serviceProfile),
      shop: shop?.id,
      canSell: !!allowed && !vault && !data.purchaseOnly,
      wallet: funds(actor),
      items: items.sort(byName),
    };
  }
  const { quantity, item: id } = selection;
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999) return { error: "changed" };
  const item = goods.find((i) => i.id === id);
  const result = item && offer(item, quantity);
  if (!result || result.limit < quantity) return { error: "changed" };
  const { row, unit, revision } = result;
  const quote = {
    actor: actor.name,
    shop: shop.name,
    name: row.name,
    quantity,
    price: row.price,
    direction: selection.direction,
  };
  const fingerprint = JSON.stringify([quote, unit, revision, item.type, item.img]);
  if (action === "quote") return { quote, fingerprint };
  if (action !== "confirm" || fingerprint !== expected) return { error: "changed" };
  // No await between the last check and handing off to Item Piles' active GM.
  const sale = await api.tradeItems(seller, buyer, [{ item: id, quantity, paymentIndex: 0 }], { interactionId });
  if (
    !sale?.itemDeltas?.some((d) => d.quantity === quantity && d.item?.name === row.name && d.item?.type === item.type)
  )
    return { error: "uncertain" };
  return { ok: true };
}
