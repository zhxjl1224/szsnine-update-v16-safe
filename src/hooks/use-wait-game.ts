import { useEffect, useState } from "react";

const KEY = "szs-wait-game-enabled";
const EVENT = "wait-game-pref";

export function readWaitGame() {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(KEY) !== "0";
}
export function saveWaitGame(on: boolean) {
  window.localStorage.setItem(KEY, on ? "1" : "0");
  window.dispatchEvent(new Event(EVENT));
}
/** null until hydrated, then whether the waiting mini-game popup is enabled. */
export function useWaitGame() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    const sync = () => setOn(readWaitGame());
    sync(); window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return on;
}
