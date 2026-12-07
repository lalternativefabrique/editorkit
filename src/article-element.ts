import { html, LitElement, nothing } from "lit";

import { formatReadingSpeed, formatReadingTime, labelsFor, nextReadingSpeed, type ArticleAudio, type ArticleAudioLabels, type ArticleTranslation } from "./article-core";
import { createReadAlong } from "./read-along";

export * from "./article-core";
export { createReadAlong } from "./read-along";

export class LaltArticlePlayer extends LitElement {
  static properties = {
    audio: { attribute: false },
    article: { attribute: false },
    labels: { attribute: false },
    lang: { type: String },
  };

  declare audio: ArticleAudio | undefined;
  declare article: HTMLElement | undefined;
  declare labels: ArticleAudioLabels | undefined;

  private detach: (() => void) | null = null;

  protected createRenderRoot() {
    return this;
  }

  private attach() {
    const audio = this.audio;
    if (!audio || !this.isConnected) return;
    const unsubscribe = audio.subscribe(() => this.requestUpdate());
    const stopReadAlong = createReadAlong(audio, () => this.article ?? this.closest("article"));
    this.detach = () => {
      unsubscribe();
      stopReadAlong();
      audio.stop();
    };
  }

  private release() {
    this.detach?.();
    this.detach = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this.attach();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.release();
  }

  protected willUpdate(changed: Map<string, unknown>) {
    if (!changed.has("audio")) return;
    this.release();
    this.attach();
  }

  protected render() {
    const audio = this.audio;
    if (!audio) return nothing;
    const reading = audio.getSnapshot();
    if (reading.state === "unavailable") return nothing;
    const labels = this.labels ?? labelsFor(this.lang || "fr");
    const playing = reading.state === "playing";
    const active = reading.state !== "idle";
    const duration = reading.duration;
    const fill = duration ? Math.min(1, reading.position / duration) : 0;
    const detail = active ? (duration ? `${labels.remaining ?? ""} ${formatReadingTime(duration - reading.position)}`.trim() : labels.reading) : null;
    return html`
      <section class="lalt-article-player" aria-label=${labels.region} data-state=${reading.state}>
        <button type="button" class="lalt-article-play" aria-label=${playing ? labels.pause : labels.play} @click=${audio.toggle}>
          ${reading.state === "loading" ? html`<span aria-hidden="true" class="lalt-article-spinner"></span>` : playing ? "❚❚" : "▶"}
        </button>
        <div class="lalt-article-player-text">
          <span class="lalt-article-player-title">${labels.listen}</span>
          ${detail ? html`<span class="lalt-article-player-detail">${detail}</span>` : nothing}
        </div>
        <div class="lalt-article-player-actions">
          ${active
            ? html`<button type="button" class="lalt-article-round lalt-article-wide-only" aria-label=${labels.back ?? "−15"} @click=${() => audio.skip(-15)}>−15</button>
                <button type="button" class="lalt-article-round lalt-article-wide-only" aria-label=${labels.forward ?? "+15"} @click=${() => audio.skip(15)}>+15</button>`
            : nothing}
          <button type="button" class="lalt-article-pill" aria-label=${labels.speed ?? ""} @click=${() => audio.setRate(nextReadingSpeed(reading.rate))}>
            ${formatReadingSpeed(reading.rate, this.lang || "fr")}
          </button>
        </div>
        <div class="lalt-article-segments">
          <button
            type="button"
            style="flex-grow:1"
            aria-label=${labels.progress}
            @click=${(e: MouseEvent) => {
              if (!duration) return;
              const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
              audio.seek(((e.clientX - box.left) / box.width) * duration);
            }}
          >
            <span style=${`width:${fill * 100}%`}></span>
          </button>
        </div>
      </section>
    `;
  }
}

if (typeof customElements !== "undefined" && !customElements.get("lalt-article-player")) {
  customElements.define("lalt-article-player", LaltArticlePlayer);
}

declare global {
  interface HTMLElementTagNameMap {
    "lalt-article-player": LaltArticlePlayer;
  }
}

export interface ArticleMountOptions {
  title?: string;
  html: string;
  audio?: ArticleAudio;
  audioLabels?: ArticleAudioLabels;
  lang?: string;
  translations?: ArticleTranslation[];
  className?: string;
}

export function mountArticle(target: HTMLElement, { title, html: body, audio, audioLabels, lang = "fr", translations, className }: ArticleMountOptions): () => void {
  const article = document.createElement("article");
  article.lang = lang;
  article.className = className ? `lalt-article-page ${className}` : "lalt-article-page";
  if (title) {
    const heading = article.appendChild(document.createElement("h1"));
    heading.className = "lalt-article-title";
    heading.textContent = title;
  }
  if (translations?.length) {
    const nav = article.appendChild(document.createElement("nav"));
    nav.className = "lalt-article-translations";
    for (const t of translations) {
      const link = nav.appendChild(document.createElement("a"));
      link.href = t.href;
      link.lang = t.lang;
      link.hreflang = t.lang;
      link.textContent = t.label;
    }
  }
  if (audio) {
    const player = article.appendChild(document.createElement("lalt-article-player"));
    player.lang = lang;
    player.labels = audioLabels;
    player.audio = audio;
  }
  const prose = article.appendChild(document.createElement("div"));
  prose.className = "lalt-article";
  prose.innerHTML = body;
  target.appendChild(article);
  return () => article.remove();
}
