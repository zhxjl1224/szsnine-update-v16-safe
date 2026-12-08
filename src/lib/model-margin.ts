import { CHANNEL_A_CREDITS_PER_YUAN, CHANNEL_B_CREDITS_PER_YUAN, SITE_CREDITS_PER_YUAN } from "./pricing";
import { JUNLI_CREDITS_PER_YUAN } from "./junli-credits";

/** Preview only: never feeds billing. Unknown exchange rates cannot establish a margin. */
export function modelMargin(source: string, upstreamCredits: number | undefined, siteCredits: string) {
  const rate = source === "A" ? CHANNEL_A_CREDITS_PER_YUAN : source === "B" ? CHANNEL_B_CREDITS_PER_YUAN
    : ["C", "D", "I"].includes(source) ? JUNLI_CREDITS_PER_YUAN : null;
  const cost = rate && typeof upstreamCredits === "number" && Number.isFinite(upstreamCredits) && upstreamCredits >= 0
    ? upstreamCredits / rate : null;
  const amount = Number(siteCredits);
  const sale = siteCredits.trim() !== "" && Number.isFinite(amount) && amount >= 0 ? amount / SITE_CREDITS_PER_YUAN : null;
  return { cost, sale, profit: cost !== null && sale !== null ? sale - cost : null };
}