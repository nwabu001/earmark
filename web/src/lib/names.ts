/** Friendly names for addresses, kept only in this browser. */
const KEY = "earmark.names";

function load(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function nameFor(address: string): string | undefined {
  return load()[address];
}

export function saveName(address: string, name: string) {
  const all = load();
  if (name.trim()) all[address] = name.trim().slice(0, 40);
  else delete all[address];
  localStorage.setItem(KEY, JSON.stringify(all));
}
