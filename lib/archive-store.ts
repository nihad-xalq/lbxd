import type { Museum } from "./types";

const KEY = "salon-archive";

let memory: Museum | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeArchive(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function rememberArchive(museum: Museum) {
  memory = museum;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(museum));
  } catch {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* a full store still lives in this tab */
    }
  }
  emit();
}

export function recallArchive(): Museum | null {
  if (memory) return memory;
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    memory = JSON.parse(raw) as Museum;
    return memory;
  } catch {
    return null;
  }
}

export function forgetArchive() {
  memory = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* the tab can still continue without storage */
  }
  emit();
}
