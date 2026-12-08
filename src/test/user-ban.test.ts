import { expect, it } from "vitest";
import { clientIp } from "@/lib/user-ban";
const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
it("uses the first forwarded IP and prefers the edge header", () => {
  expect(clientIp(h({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
  expect(clientIp(h({ "cf-connecting-ip": "5.6.7.8", "x-forwarded-for": "1.2.3.4" }))).toBe("5.6.7.8");
  expect(clientIp(h({}))).toBeNull();
});
