import { audit } from "../../common/audit.js";
import { MODULE_ID } from "../../../constants.ts";
import { reviewedInventory } from "../../common/inventory-actions.js";
import { usableItem } from "../../identification/index.js";
import { protectRecipes, protectExperiments } from "../identification.js";
import { SvelteApplication } from "../../../applications/svelte-application.ts";
import { confirmation as dialog } from "../../common/confirmation.js";
import { serviceProfile } from "../../common/service-profile.js";
import { groupStorageChanged, isGroupInventory } from "../../common/group-storage.js";
import { logger, reportError } from "../../../logger.ts";
import { hiddenPileItem, ownedActors, quantity } from "../../common/documents.js";
import { changeHook, serviceAllowed } from "../../common/service-access.js";
import { catalog, providers, type } from "../integrations/registry.ts";
import {
  acceptsDeposits,
  allowsWithdrawals,
  canUse,
  experimentProviders,
  isStation,
  saveStation,
  selectionOf,
} from "../station.js";
import { outcomeOf } from "../outcomes.ts";
import { validateMix } from "../experiments.ts";
import { label, settingsChanged, useCraftSheet } from "../settings.ts";
import { changeLink, linksOf } from "../links.js";
import { contained, storedMaterials, withdrawMaterials } from "../storage.js";
import { review } from "../catalog.ts";
import { itemPreview } from "../item-preview.js";
import { matchesVersion } from "../../common/module-requirement.ts";
import Workbench from "./workbench.svelte";

function changed() {
  ui.notifications.warn(label("changed"));
}

const confirmation = (title, accept) => dialog(label, title, accept);

function confirmWithdrawal(plan) {
  const { line, show } = confirmation("withdraw", "confirmWithdraw");
  line("strong", plan.name + " → " + plan.recipient);
  line("p", label("withdrawHint"));
  const list = (rows) => {
    const ul = line("ul", "");
    for (const [name, amount] of rows) line("li", amount + " × " + name, ul);
  };
  list(plan.totals);
  if (plan.outstanding.length) {
    line("strong", label("outstanding"));
    list(plan.outstanding);
  }
  return show();
}

function confirmDeposit(actor, station, copy) {
  const remove = copy.link === "remove";
  const { content, line, show } = confirmation(remove ? "unlink" : "deposit", remove ? "unlink" : "confirmDeposit");
  content.className = "workbench-deposit";
  line("strong", copy.name);
  if (copy.link) {
    line("p", station.name);
    line("p", label(remove ? "unlinkHint" : "linkHint"));
  } else {
    line("p", actor.name + " → " + station.name);
    if (copy.remaining !== undefined) line("p", label("remaining") + " " + copy.remaining);
    line("p", label(copy.book ? "moveBook" : "moveRecipe"));
    line("p", label("moveRisk"));
  }
  return show();
}

function withLinks(station, provider, recipes) {
  const ids = new Set(
    linksOf(station)
      .filter((l) => l.provider === provider)
      .map((l) => l.recipeId),
  );
  const enabled = acceptsDeposits(station);
  return recipes.map((recipe) => {
    const linked = ids.has(recipe.id);
    const show = linked ? game.user.isGM : enabled;
    const deposits = show ? [{ uuid: recipe.id, name: recipe.name, link: linked ? "remove" : "add" }] : [];
    return { ...recipe, station: linked, deposits };
  });
}

// A stack can share a single use counter. Never split one or merge two books on deposit.
function withDeposits({ actor, station }, recipes) {
  if (!acceptsDeposits(station) || !recipes.some((r) => r.personal && r.items?.length)) return recipes;
  const api = game.itempiles.API;
  const eligible = new Map(api.getActorItems(actor).map((i) => [i.uuid, i]));
  const inventory = Array.from(station.items);
  const options = (copy) => {
    const item = eligible.get(copy.uuid);
    if (
      !item ||
      item.parent !== actor ||
      actor.items.get(item.id) !== item ||
      item.getFlag(MODULE_ID, "pending") ||
      hiddenPileItem(item) ||
      !usableItem(item, "Workbench") ||
      contained(item) ||
      quantity(item) !== 1 ||
      station.items.has(item.id) ||
      api.findSimilarItem(inventory, item)
    )
      return [];
    return [{ ...copy, revision: item._stats?.modifiedTime }];
  };
  return recipes.map((r) => (r.personal && r.items?.length ? { ...r, deposits: r.items.flatMap(options) } : r));
}

function integration(station, actor, token, id) {
  const definition = providers.find((p) => p.id === id);
  const client = definition?.isActive() && definition.connect();
  const valid = () =>
    !!client &&
    foundry.utils.fromUuidSync(actor.uuid) === actor &&
    (!token || foundry.utils.fromUuidSync(token.uuid) === token) &&
    canUse(station, actor, token) &&
    definition.isActive() &&
    (selectionOf(station)?.includes(id) ?? true) &&
    client.accepts?.(actor) !== false;
  const context = { station, actor, token, valid };
  if (!client?.recipes) return { client, context };
  return {
    client: { ...client, recipes: async (ctx) => protectRecipes(ctx.actor, await client.recipes(ctx)) },
    context,
  };
}

class WorkbenchWindow extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 780, height: 685 },
    window: { icon: "fa-solid fa-hammer", resizable: true },
  };
  component = Workbench;

  subscriptions = [];
  unsubscribe() {
    for (const [hook, key] of this.subscriptions.splice(0)) Hooks.off(hook, key);
  }
  _tearDown(options) {
    this.unsubscribe();
    super._tearDown(options);
  }

  refresh() {
    if (!isStation(this.station) || !serviceAllowed(this.station, type, game.user, false)) return this.close();
    return this.render();
  }

  async _renderHTML() {
    const { station, token } = this;
    const source = this.source;
    const actors = ownedActors();
    const actor = actors.some((a) => a.uuid === source) && foundry.utils.fromUuidSync(source);
    const usable = !!actor && canUse(station, actor, token);
    const selected = selectionOf(station);
    const gm = game.user.isGM;
    const available = catalog(selected);
    const visiting = () => usable && this.source === source && this.token === token && this.rendered;
    const experiments = experimentProviders(station);
    const systems = (id) => {
      if (!usable || !experimentProviders(station).includes(id)) return [];
      const { client, context } = integration(station, actor, token, id);
      if (!context.valid()) return [];
      try {
        return protectExperiments(actor, client.experiments?.(context) ?? []);
      } catch (error) {
        logger.debug("Reading experimentation systems", id, error);
        return [];
      }
    };
    return {
      station: { ...serviceProfile(station), note: station.getFlag("item-piles", "data").workbenchNote },
      actors,
      source,
      usable,
      craftSheet: useCraftSheet(),
      withdrawals: allowsWithdrawals(station),
      describe: async (part) => {
        if (!visiting() || !canUse(station, actor, token)) return;
        const info = await itemPreview(part, actor);
        if (visiting() && canUse(station, actor, token)) return info;
      },
      storage: (materials) =>
        usable && this.source === source && canUse(station, actor, token)
          ? storedMaterials(actor, materials, allowsWithdrawals(station))
          : undefined,
      select: (uuid) => {
        this.source = uuid;
        return this.refresh();
      },
      refresh: () => this.refresh(),
      experiments: available.flatMap(({ id, name }) =>
        systems(id).map((system) => ({
          provider: { id, name },
          id: system.id,
          name: system.name,
          components: useCraftSheet() && system.mix ? system.components : undefined,
        })),
      ),
      experiment: async (option, ingredients) => {
        if (!visiting()) return changed();
        const system = systems(option.provider.id).find((s) => s.id === option.id);
        if (!system || system.name !== option.name) return changed();
        if (!ingredients) return (await system.open()) === false ? changed() : true;
        if (!useCraftSheet() || !system.mix || !validateMix(option.components, system.components, ingredients))
          return changed();
        const parts = system.components.map((c) => ({
          name: c.name,
          quantity: ingredients.filter((id) => id === c.id).length,
        }));
        const result = await reviewedInventory(actor, parts, [], () => system.mix(ingredients));
        audit(actor, "EXPERIMENT", {
          item: system.name,
          provider: option.provider.id,
          station,
          result: outcomeOf(result).status || "unknown",
        });
        if (visiting() && canUse(station, actor, token) && experimentProviders(station).includes(option.provider.id))
          return result;
      },
      providers: available.map(({ id, name, icon }) => {
        const method = { id, name, icon, direct: false, eligible: false };
        if (!usable) return method;
        const { client, context } = integration(station, actor, token, id);
        if (!context.valid()) return method;
        return {
          ...method,
          eligible: true,
          direct: !!client.craft,
          read:
            client.recipes &&
            (async () => {
              const recipes = await client.recipes(context);
              if (!context.valid() || !Array.isArray(recipes)) return [];
              return client.canLink ? withLinks(station, id, recipes) : withDeposits(context, recipes);
            }),
        };
      }),
      manage: gm && {
        experiments,
        deposits: acceptsDeposits(station),
        withdrawals: allowsWithdrawals(station),
        providers: providers.map((p) => {
          const result = p.diagnose();
          const installed = game.modules.get(p.id)?.version;
          const tested = p.testedVersion;
          const pack = result.ok && p.recipePack?.system === game.system.id && game.packs.get(p.recipePack.id);
          return {
            id: p.id,
            name: p.name,
            installed,
            tested,
            verified: !!tested && matchesVersion(installed, { minimum: tested, maximum: tested }),
            capabilities: result.ok ? result.capabilities : p.capabilities,
            enabled: selected?.includes(p.id) ?? true,
            pack: pack?.visible ? { label: pack.metadata.label, open: () => pack.render(true) } : undefined,
            status: !p.isEnabled() ? "off" : result.ok ? "ready" : result.reason,
            dependency: !result.ok && result.moduleId !== p.id ? result.moduleId : "",
          };
        }),
        sheet: () => station.sheet.render({ force: true, bypassItemPiles: true }),
        config: () => game.itempiles.API.showItemPileConfig(station),
        save: async (enabled, deposits, withdrawals, experiments) => {
          const saved = await saveStation(station, enabled, deposits, withdrawals, experiments);
          if (!saved) return false;
          await this.refresh();
          return true;
        },
      },
      deposit: async (id, recipeId, selection) => {
        const remove = selection.link === "remove";
        const allowed = () => visiting() && (remove ? game.user.isGM : acceptsDeposits(station));
        if (!allowed()) return changed();
        if (!game.users.activeGM) return ui.notifications.warn(label("needGM"));
        if ((await confirmDeposit(actor, station, selection)) !== true) return;
        if (!allowed()) return changed();
        const { client, context } = integration(station, actor, token, id);
        if (!context.valid()) return changed();
        const recipes = await client.recipes?.(context);
        const recipe = recipes?.find((r) => r.id === recipeId);
        if (!allowed() || !context.valid() || !recipe) return changed();
        if (selection.link) {
          if (
            !client.canLink ||
            recipe.name !== selection.name ||
            recipeId !== selection.uuid ||
            !(await changeLink(context, id, recipeId, remove))
          )
            return changed();
          audit(actor, remove ? "UNLINK_RECIPE" : "LINK_RECIPE", { station, item: recipe.name, provider: id });
          ui.notifications.info(label(remove ? "unlinked" : "linked"));
          return;
        }
        const [current] = withDeposits(context, [recipe]);
        const copy = current.deposits?.find(
          (c) =>
            c.uuid === selection.uuid &&
            c.revision === selection.revision &&
            c.name === selection.name &&
            c.remaining === selection.remaining &&
            c.destroyedWhenSpent === selection.destroyedWhenSpent &&
            c.consumedOnLearn === selection.consumedOnLearn &&
            c.book === selection.book,
        );
        const item = copy && actor.items.find((i) => i.uuid === copy.uuid);
        if (!item) return changed();
        if (!game.users.activeGM) return ui.notifications.warn(label("needGM"));
        const moved = await game.itempiles.API.transferItems(actor, station, [{ _id: item.id, quantity: 1 }]);
        if (!moved?.length) return changed();
        audit(actor, "DEPOSIT_RECIPE", { station, item: recipe.name, provider: id, quantity: 1 });
        ui.notifications.info(label("deposited"));
      },
      perform: async (id, recipeId, search, action, expected, vaultId) => {
        if (!visiting()) return changed();
        const { client, context } = integration(station, actor, token, id);
        if (!context.valid()) return changed();
        let recipe;
        if (recipeId) {
          const recipes = await client.recipes?.(context);
          recipe = recipes?.find((r) => r.id === recipeId);
          if (!recipe || !context.valid() || !visiting()) return changed();
        }
        if (action === "open") {
          if ((await client.open(context, recipeId, search)) === false) return changed();
          return true;
        }
        if (!recipe || (action !== "confirm" && action !== "withdraw")) return changed();
        const preview = (await recipe.prepare?.()) ?? recipe.preview?.() ?? {};
        if (!visiting() || !context.valid() || review(recipe, preview) !== expected) return changed();
        if (action === "withdraw") {
          const allowed = () => visiting() && context.valid() && allowsWithdrawals(station) && useCraftSheet();
          if (!allowed() || !vaultId || !preview.ingredients?.length) return changed();
          if (!game.users.activeGM) return ui.notifications.warn(label("withdrawGM"));
          const plan = storedMaterials(actor, preview.ingredients, true, vaultId)?.[0]?.plan;
          if (!plan) return ui.notifications.warn(label("storageChanged"));
          if ((await confirmWithdrawal(plan)) !== true) return;
          if (!allowed()) return changed();
          const current = (await client.recipes(context)).find((r) => r.id === recipeId);
          if (!current || !allowed()) return changed();
          const latest = (await current.prepare?.()) ?? current.preview?.();
          if (!allowed() || !latest?.ingredients || review(current, latest) !== expected) return changed();
          const result = await withdrawMaterials(actor, latest.ingredients, plan);
          if (result !== "withdrawn") return ui.notifications.warn(label(result));
          ui.notifications.info(label(result));
          return true;
        }
        if (preview.blocked) return changed();
        const inputs = [...(preview.ingredients ?? []), ...(recipe.items ?? []).filter((i) => i.destroyedWhenSpent)];
        const craft = async (run) => {
          const result = await reviewedInventory(actor, inputs, preview.result, run);
          audit(actor, "CRAFT", {
            item: recipe.name,
            provider: id,
            station,
            result: result === false ? "refused" : outcomeOf(result).status,
          });
          return result;
        };
        if (client.craft) {
          const result = await craft(() => client.craft(context, recipeId, preview.continuation));
          if (result === false) return changed();
          if (useCraftSheet() && visiting() && context.valid()) return outcomeOf(result);
          return;
        }
        if (!useCraftSheet() || !preview.start) return changed();
        const response = await craft(() => preview.start());
        if (!visiting() || !context.valid()) return;
        // A provider with its own detailed report already handles notifications.
        if (response === "failure") ui.notifications.warn(label("craftFailed"));
        if (response === "success" || response === "started") ui.notifications.info(label(response));
        return outcomeOf(response);
      },
    };
  }
}

/** One window per station. A new interaction always rebinds the inspecting actor and token. */
export async function open(station, source, token) {
  if (!isStation(station) || !serviceAllowed(station, type)) return;
  const id = type + "-" + station.uuid.replaceAll(".", "-");
  const existing = foundry.applications.instances.get(id);
  const app = existing ?? new WorkbenchWindow({ id, window: { title: station.name } });
  app.station = station;
  app.token = token;
  const choices = source ? [] : ownedActors();
  app.source = source?.uuid ?? (choices.length === 1 ? choices[0].uuid : "");
  if (!existing) {
    const subscriptions = app.subscriptions;
    const listen = (name, fn) => subscriptions.push([name, Hooks.on(name, fn)]);
    const update = () => {
      if (app.rendered) void app.refresh().catch((error) => reportError(label("title"), error));
    };
    listen(changeHook, update);
    listen(groupStorageChanged, update);
    listen(settingsChanged, update);
    for (const p of providers) {
      if (!p.refreshHooks || !p.isActivable()) continue;
      for (const hook of p.refreshHooks)
        listen(hook, () => {
          if (p.isEnabled() && (selectionOf(station)?.includes(p.id) ?? true)) update();
        });
    }
    for (const hook of [
      "createActor",
      "updateActor",
      "deleteActor",
      "createItem",
      "updateItem",
      "deleteItem",
      "updateToken",
      "deleteToken",
      "updateUser",
      "userConnected",
      "canvasReady",
    ]) {
      listen(hook, (doc, changes) => {
        const actor = doc?.documentName === "Actor" ? doc : (doc?.actor ?? doc?.parent ?? doc);
        if (
          actor === station ||
          actor?.uuid === app.source ||
          isGroupInventory(actor) ||
          ["vault", "banker", "banker-qol", "quartermaster-qol"].includes(actor?.flags?.["item-piles"]?.data?.type) ||
          (hook === "updateActor" && changes?.flags?.["item-piles"]?.data) ||
          doc === app.token ||
          doc?.documentName === "User" ||
          hook === "canvasReady"
        )
          update();
      });
    }
    try {
      return await app.render({ force: true });
    } catch (error) {
      app.unsubscribe();
      throw error;
    }
  }
  await app.render({ force: true });
  app.bringToFront();
}
