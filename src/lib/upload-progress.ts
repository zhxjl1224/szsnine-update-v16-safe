// Call-site fetch override: keep Start serialization and auth headers intact.
export function uploadProgressFetch(onProgress: (percent: number) => void) {
  return async (input: string | Request | URL, options?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : undefined;
    const init: RequestInit = { ...(request ? { method: request.method, headers: request.headers, credentials: request.credentials, signal: request.signal } : {}), ...options };
    if (request && options?.body === undefined && request.method !== "GET" && request.method !== "HEAD") init.body = await request.blob();
    const url = request?.url ?? String(input);
    return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(init.method ?? "POST", url);
    xhr.responseType = "arraybuffer";
    xhr.withCredentials = init.credentials === "include";
    new Headers(init.headers).forEach((value, key) => xhr.setRequestHeader(key, value));
    const abort = () => xhr.abort();
    const cleanup = () => init.signal?.removeEventListener("abort", abort);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(99, Math.floor(event.loaded / event.total * 100)));
    };
    xhr.onload = () => {
      cleanup();
      const headers = new Headers();
      xhr.getAllResponseHeaders().trim().split(/[\r\n]+/).filter(Boolean).forEach((line) => {
        const colon = line.indexOf(":");
        if (colon > 0) headers.append(line.slice(0, colon), line.slice(colon + 1).trim());
      });
      resolve(new Response(xhr.status === 204 || xhr.status === 205 || xhr.status === 304 ? null : xhr.response, { status: xhr.status, statusText: xhr.statusText, headers }));
    };
    xhr.onerror = () => { cleanup(); reject(new TypeError("Failed to fetch")); };
    xhr.onabort = () => { cleanup(); reject(new DOMException("Aborted", "AbortError")); };
    if (init.signal?.aborted) { reject(new DOMException("Aborted", "AbortError")); return; }
    init.signal?.addEventListener("abort", abort, { once: true });
    onProgress(0);
    xhr.send(init.body as XMLHttpRequestBodyInit | null | undefined);
    });
  };
}

export function replaceUploadedMedia<T extends { id: string }>(files: T[], oldId: string, replacement: T): T[] {
  return files.map((file) => file.id === oldId ? replacement : file);
}