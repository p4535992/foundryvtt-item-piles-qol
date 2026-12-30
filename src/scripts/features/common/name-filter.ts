import { NameSearch } from "../../lib/name-search/name-search.js";
import { babeleLabels } from "../../lib/babele.js";
import { unidentified } from "../identification/index.js";

/** Search all visible entries while mounting only one additional group at a time. */
export const pageSize = 100;

/** Index the visible names once per list. Suggestions never determine inventory identity. */
export function indexNames<T>(rows: T[], labels: (row: T) => string[], { expandLabels = true } = {}) {
  let index: NameSearch<string> | undefined;
  const byName = new Map<string, T[]>();
  return (input: string) => {
    const query = input.trim().toLocaleLowerCase();
    if (!query) return rows;
    if (!index) {
      const alternate = expandLabels ? babeleLabels(undefined, (item: Item) => !unidentified(item)) : undefined;
      for (const row of rows) {
        const names = labels(row);
        for (const label of alternate ? [...names, ...names.map(alternate)] : names) {
          if (!label) continue;
          if (!byName.has(label)) byName.set(label, []);
          byName.get(label)!.push(row);
        }
      }
      index = new NameSearch(byName.keys());
    }
    const names =
      NameSearch.normalize(query).length < 2
        ? Array.from(byName.keys()).filter((name) => name.toLocaleLowerCase().includes(query))
        : index.search(query, { suggestions: true });
    return [...new Set(names.flatMap((name) => byName.get(name)!))];
  };
}
