import { useEffect, useRef, useState } from "react";

// Briefly show successful completion, then remove the upload indicator.
export function useUploadProgress(files: readonly unknown[], scope: string) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const previous = useRef({ files, scope });

  useEffect(() => {
    const changedScope = previous.current.scope !== scope;
    const removedFiles = files.length < previous.current.files.length;
    previous.current = { files, scope };
    // File additions during an upload must not clear its live progress.
    if (changedScope || (removedFiles && !busy)) setProgress(null);
  }, [files, scope, busy]);

  useEffect(() => {
    if (progress !== 100) return;
    const timer = setTimeout(() => setProgress(null), 600);
    return () => clearTimeout(timer);
  }, [progress]);

  return { busy, setBusy, progress, setProgress };
}