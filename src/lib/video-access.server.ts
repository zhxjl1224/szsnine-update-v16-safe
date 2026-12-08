const encoder = new TextEncoder();

export async function videoSignature(id: string, expires: number, secret: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`${id}:${expires}`));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function validVideoSignature(id: string, expires: number, signature: string, secret: string, now = Date.now()) {
  if (!Number.isSafeInteger(expires) || expires <= now || expires > now + 60 * 60 * 1000 || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const expected = await videoSignature(id, expires, secret);
  let difference = 0;
  for (let index = 0; index < expected.length; index++) difference |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
  return difference === 0;
}