import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Article, ArticlePlayer, formatReadingSpeed, formatReadingTime, nextReadingSpeed, type ArticleAudio, type ArticleReading } from "./article";

const reading = (over: Partial<ArticleReading>): ArticleAudio => {
  const snapshot: ArticleReading = { state: "idle", position: 0, buffered: 0, duration: null, rate: 1, ...over };
  return { getSnapshot: () => snapshot, subscribe: () => () => {}, toggle() {}, stop() {}, seek() {}, skip() {}, setRate() {} };
};

describe("Article", () => {
  it("has no player without an adapter", () => {
    expect(renderToStaticMarkup(<Article title="T" html="<p>x</p>" />)).not.toContain("button");
  });

  it("offers listening through the adapter", () => {
    expect(renderToStaticMarkup(<Article html="<p>x</p>" audio={reading({})} />)).toContain("Écouter");
  });

  it("hides the player when the adapter cannot read", () => {
    expect(renderToStaticMarkup(<Article html="<p>x</p>" audio={reading({ state: "unavailable" })} />)).not.toContain("button");
  });

  it("shows the running reading", () => {
    const html = renderToStaticMarkup(<Article html="<p>x</p>" audio={reading({ state: "playing", position: 65, duration: 120 })} />);
    expect(html).toContain("1:05");
    expect(html).toContain("Pause");
    expect(html).toContain("Avancer de 15 secondes");
    expect(html).toContain("reste 0:55");
  });

  it("splits the reading into the chapters the voice reads", () => {
    const spoken = "Titre\n\nPourquoi c'est important.\n\nParce que ça compte beaucoup.\n\nLe résumé de toute l'histoire, plus long que le reste du texte.";
    const html = renderToStaticMarkup(
      <ArticlePlayer
        audio={reading({ state: "playing", position: 20, duration: 30, text: spoken })}
        article={{ current: null }}
        chapters={[
          { label: "Pourquoi", text: "Parce que ça compte beaucoup." },
          { label: "Résumé", text: "Le résumé de toute l'histoire, plus long que le reste du texte." },
        ]}
      />,
    );
    expect(html).toContain("En cours · Résumé");
    expect(html).toContain('aria-current="true"');
    expect(html.match(/flex-grow/g)?.length).toBe(2);
  });

  it("announces the length before the first listen", () => {
    const html = renderToStaticMarkup(
      <ArticlePlayer audio={reading({})} article={{ current: null }} chapters={[{ label: "Résumé", text: "a".repeat(1800) }]} />,
    );
    expect(html).toContain("Écouter cet article · 2 min");
  });
});

describe("languages", () => {
  it("speaks the article's language", () => {
    const html = renderToStaticMarkup(<Article lang="en-GB" html="<p>x</p>" audio={reading({})} />);
    expect(html).toContain('lang="en-GB"');
    expect(html).toContain("Listen to this article");
  });

  it("links the translations", () => {
    const html = renderToStaticMarkup(<Article html="<p>x</p>" translations={[{ lang: "en", label: "English", href: "/en/a" }]} />);
    expect(html).toContain('hrefLang="en"');
  });
});

describe("reading controls", () => {
  it("formats and cycles", () => {
    expect(formatReadingTime(9)).toBe("0:09");
    expect(nextReadingSpeed(1.5)).toBe(2);
    expect(formatReadingSpeed(1.25, "fr")).toBe("1,25×");
  });
});
