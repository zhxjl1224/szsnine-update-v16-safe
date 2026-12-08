import { createFileRoute } from "@tanstack/react-router";
import { PRIVACY_TEXT, TERMS_TEXT } from "@/lib/legal-text";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "用户协议与隐私政策 · Szsnine" },
      { name: "description", content: "Szsnine 用户协议与隐私政策全文。" },
      { property: "og:title", content: "用户协议与隐私政策 · Szsnine" },
      { property: "og:description", content: "Szsnine 用户协议与隐私政策全文。" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TermsPage,
});

function Doc({ id, title, text }: { id: string; title: string; text: string }) {
  return (
    <section id={id} className="space-y-3">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {text.split("\n").map((line, i) => {
        const heading = /^[一二三四五六七八九十]+、/.test(line);
        return heading ? <h3 key={i} className="pt-4 text-lg font-semibold">{line}</h3> : <p key={i} className="leading-relaxed text-muted-foreground">{line}</p>;
      })}
    </section>
  );
}

function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-12 px-5 py-10">
      <Doc id="terms" title="《用户协议》" text={TERMS_TEXT} />
      <Doc id="privacy" title="《隐私政策》" text={PRIVACY_TEXT} />
    </main>
  );
}
