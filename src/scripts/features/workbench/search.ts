import { NameSearch } from "../../lib/name-search/name-search.js";

/** Search all visible entries while mounting only one additional group at a time. */
export const pageSize = 100;

/** Index the visible names once per list. Suggestions are for browsing only, never inventory identity. */
export function indexNames<T>(rows: T[], labels: (row: T) => string[]) {
  let index: NameSearch<string> | undefined;
  const byName = new Map<string, T[]>();
  return (input: string) => {
    const query = input.trim().toLocaleLowerCase();
    if (!query) return rows;
    if (!index) {
      for (const row of rows) {
        for (const label of labels(row)) {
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
