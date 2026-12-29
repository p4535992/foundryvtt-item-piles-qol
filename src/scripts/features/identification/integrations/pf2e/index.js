/** PF2e maintains the item's mystified data when changing status. */
export default {
  id: "pf2e",
  isActivable: (item) => game.system?.id === "pf2e" && typeof item.setIdentificationStatus === "function",
  matches: (item) =>
    ["unidentified", "misidentified"].includes(item.system?.identification?.status ?? item.identificationStatus),
  mask(item) {
    const data = item.system?.identification;
    const mask = data?.[data.status];
    return { name: mask?.name, img: mask?.img, description: mask?.data?.description?.value };
  },
  identify: (item) => item.setIdentificationStatus("identified"),
};
