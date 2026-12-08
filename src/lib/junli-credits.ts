export const JUNLI_CREDITS_PER_YUAN = 100;

export function junliYuan(credits: number) {
  return credits / JUNLI_CREDITS_PER_YUAN;
}

export function junliBalance(body: unknown) {
  if (!body || typeof body !== "object" || !("balance" in body)) throw new Error("上游余额格式错误");
  const balance = body.balance;
  if (typeof balance !== "number" || !Number.isFinite(balance) || balance < 0) throw new Error("上游余额格式错误");
  return { credits: balance, yuan: junliYuan(balance) };
}