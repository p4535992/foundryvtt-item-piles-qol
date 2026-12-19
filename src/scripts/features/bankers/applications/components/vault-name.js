import { getVaults } from "../../lib.js";

/** Suggest a free name and validate it against the current user's vaults. */
function vaultNames(original = "") {
  const normalize = name => name.trim().toLowerCase();
  const taken = new Set(getVaults({ userId: game.user.id }).map(vault => normalize(vault.name)));
  const base = `${game.user.name}'s Vault`;
  let initial = original || base;
  for (let n = 2; !original && taken.has(normalize(initial)); n++) initial = `${base} ${n}`;
  return {
    initial,
    duplicate: name => normalize(original) !== normalize(name) && taken.has(normalize(name)),
  };
}

export function promptVaultName(title, original) {
  const { initial, duplicate } = vaultNames(original);
  const content = document.createElement("div");
  const label = document.createElement("label");
  content.append(label);
  label.textContent = "Enter new vault name";
  const input = document.createElement("input");
  input.name = "vaultName";
  input.required = true;
  input.value = initial;
  label.append(input);
  const validate = () => input.setCustomValidity(!input.value.trim() ? "Enter a vault name." :
    duplicate(input.value) ? "You already have a vault with this name." : "");
  input.addEventListener("input", validate);
  validate();
  return foundry.applications.api.DialogV2.prompt({
    window: { title }, content, modal: true, rejectClose: false,
    ok: { callback: () => input.reportValidity() ? input.value.trim() : null },
    render: (_event, dialog) => {
      dialog.element.querySelector(".dialog-content").replaceChildren(content);
      input.focus();
    },
  });
}
