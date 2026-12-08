import { expect, it } from "vitest";
import { nextTheme, parseTheme } from "@/lib/studio-theme";
it("starts with the original theme and cycles dark then light", () => {
  expect(parseTheme(null)).toBe("default");
  expect(nextTheme("default")).toBe("dark");
  expect(nextTheme("dark")).toBe("light");
  expect(nextTheme("light")).toBe("default");
});
it("only restores the supported theme values", () => {
  expect(parseTheme("light")).toBe("light");
  expect(parseTheme("dark")).toBe("dark");
  expect(parseTheme("unexpected")).toBe("default");
});