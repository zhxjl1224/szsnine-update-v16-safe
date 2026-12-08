import { useEffect, useState } from "react";

export function useTaskClock(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), running ? 1000 : 60000);
    return () => window.clearInterval(timer);
  }, [running]);
  return now;
}