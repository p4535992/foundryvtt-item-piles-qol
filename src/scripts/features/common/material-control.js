import { MODULE_ID } from "../../constants.ts";
import { editableActor } from "./documents.js";
import { getVaultLink, linkedBank, offersMaterials } from "./vault-link.js";
import { serviceLabel } from "./native-service.js";

function eligible(actor) {
  if (!editableActor(actor)) return false;
  const data = game.itempiles.API.getActorFlagData(actor);
  return data?.enabled && ["vault", "banker", "banker-qol"].includes(data.type);
}

function sync(label, actor) {
  const input = label.querySelector("input");
  const bank = linkedBank(getVaultLink(actor));
  const inherited = !offersMaterials(bank);
  input.disabled = inherited || !eligible(actor);
  input.checked = !inherited && offersMaterials(actor);
  label.querySelector("small").textContent = inherited ? serviceLabel("BankMaterialsOff") : "";
}

/** Shared GM switch in native pile windows and the bank management view. Changes save immediately. */
export function materialControl(container, actor) {
  if (!eligible(actor)) return;
  const label = document.createElement("label");
  label.dataset.qolMaterials = actor.uuid;
  label.className = MODULE_ID + "-offer-materials";
  label.title = serviceLabel("OfferMaterialsHint");
  const input = document.createElement("input");
  input.type = "checkbox";
  label.append(input, serviceLabel("OfferMaterials"), document.createElement("small"));
  input.addEventListener("change", async () => {
    input.disabled = true;
    try {
      if (label.isConnected && eligible(actor) && offersMaterials(linkedBank(getVaultLink(actor))))
        await actor.setFlag(MODULE_ID, "offerMaterials", input.checked);
    } catch (error) {
      ui.notifications.error(error.message);
    } finally {
      sync(label, actor);
    }
  });
  sync(label, actor);
  container.append(label);
}

/** Recheck open account controls when a GM changes their parent bank. */
export function refreshMaterialControls() {
  if (!game.user.isGM) return;
  for (const label of document.querySelectorAll("label[data-qol-materials]")) {
    const actor = foundry.utils.fromUuidSync(label.dataset.qolMaterials);
    if (eligible(actor)) sync(label, actor);
    else label.remove();
  }
}
