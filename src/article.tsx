import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";

import { chapterOffsets, createReadAlong, spokenSeconds, type ChapterMark } from "./read-along";

export { createReadAlong } from "./read-along";
export type { ReadAlongOptions, ReadAlongSource } from "./read-along";

import { formatReadingSpeed, formatReadingTime, labelsFor, nextReadingSpeed, type ArticleAudio, type ArticleAudioLabels, type ArticleTranslation } from "./article-core";

export * from "./article-core";

export type ArticleChapter = ChapterMark;

export function ArticlePlayer({
  audio,
  article,
  lang = "fr",
  labels,
  chapters = [],
  artwork,
  next,
  floating = true,
}: {
  audio: ArticleAudio;
  article: RefObject<HTMLElement | null>;
  lang?: string;
  labels?: ArticleAudioLabels;
  chapters?: ArticleChapter[];
  artwork?: string;
  next?: { label: string; href: string };
  floating?: boolean;
}) {
  const l = { ...labelsFor(lang), ...labels };
  const reading = useSyncExternalStore(audio.subscribe, audio.getSnapshot, audio.getSnapshot);
  const [follow, setFollow] = useState(true);
  const [offscreen, setOffscreen] = useState(false);
  const card = useRef<HTMLElement>(null);
  const pendingSeek = useRef<number | null>(null);

  useEffect(() => () => audio.stop(), [audio]);
  useEffect(() => createReadAlong(audio, () => article.current, { follow }), [audio, article, follow]);
  useEffect(() => {
    const el = card.current;
    if (!floating || !el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, [floating]);
  useEffect(() => {
    if (reading.state === "playing" && pendingSeek.current !== null) {
      audio.seek(pendingSeek.current);
      pendingSeek.current = null;
    }
  }, [audio, reading.state]);

  if (reading.state === "unavailable") return null;

  const playing = reading.state === "playing";
  const active = reading.state !== "idle";
  const duration = reading.duration;
  const ended = !playing && !!duration && reading.position >= duration - 0.5;
  const { offsets, length } = chapterOffsets(reading.text, chapters);
  const starts = offsets.map((o) => spokenSeconds(o, duration, length));
  const total = duration ?? spokenSeconds(length, null, length);
  const current = active ? lastIndexAtOrBefore(starts, reading.position) : -1;
  const remaining = Math.max(0, total - reading.position);
  const estimate = Math.max(1, Math.round(total / 60));

  const play = () => {
    if (ended) audio.seek(0);
    audio.toggle();
  };
  const goTo = (seconds: number) => {
    if (active) {
      audio.seek(seconds);
      if (!playing) audio.toggle();
    } else {
      pendingSeek.current = seconds;
      audio.toggle();
    }
  };
  const replay = () => goTo(0);

  const status = ended
    ? l.ended
    : active && current >= 0
      ? `${l.now} · ${chapters[current].label}`
      : chapters.length > 0
        ? `${l.listen} · ${estimate} ${l.minutes}`
        : l.listen;
  const headline = !active && chapters.length > 0 ? chapters.map((c) => c.label).join(" → ") : null;

  const segments = (chapters.length > 0 ? starts : [0]).map((start, i, all) => {
    const end = i + 1 < all.length ? all[i + 1] : total;
    const span = Math.max(end - start, 0.001);
    const fill = Math.min(1, Math.max(0, (reading.position - start) / span));
    return { start, weight: span, fill };
  });

  const track = (compact: boolean) => (
    <div className={compact ? "lalt-article-segments lalt-article-segments-compact" : "lalt-article-segments"} aria-hidden="true">
      {segments.map((s, i) => (
        <span key={i} style={{ flexGrow: s.weight }}>
          <span style={{ width: `${s.fill * 100}%` }} />
        </span>
      ))}
    </div>
  );

  const playButton = (small: boolean) => (
    <button
      type="button"
      className={small ? "lalt-article-play lalt-article-play-small" : "lalt-article-play"}
      aria-label={playing ? l.pause : l.play}
      onClick={play}
    >
      {reading.state === "loading" ? <span aria-hidden="true" className="lalt-article-spinner" /> : playing ? <PauseIcon /> : <PlayIcon />}
    </button>
  );

  return (
    <>
      <section ref={card} className="lalt-article-player" aria-label={l.region} data-state={reading.state}>
        <div className="lalt-article-player-main">
          {artwork && (
            <div className="lalt-article-artwork" style={{ backgroundImage: `url(${JSON.stringify(artwork)})` }}>
              {playing && (
                <span className="lalt-article-eq" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              )}
            </div>
          )}
          <div className="lalt-article-player-heading">
            <p className="lalt-article-player-title">{status}</p>
            {headline && <p className="lalt-article-player-headline">{headline}</p>}
          </div>
          {playButton(false)}
        </div>

        <div className="lalt-article-track">
          {track(false)}
          <input
            type="range"
            aria-label={l.progress}
            min={0}
            max={Math.max(total, reading.buffered, 0.1)}
            step={0.1}
            value={reading.position}
            disabled={!active}
            onChange={(e) => audio.seek(Number(e.target.value))}
          />
          <div className="lalt-article-times">
            <span>{formatReadingTime(reading.position)}</span>
            <span>{duration ? `${l.remaining} ${formatReadingTime(remaining)}` : active ? l.reading : ""}</span>
          </div>
        </div>

        <div className="lalt-article-controls">
          {chapters.length > 1 && (
            <div className="lalt-article-chapters" role="group" aria-label={l.chapters}>
              {chapters.map((c, i) => (
                <button key={c.label} type="button" aria-current={i === current ? "true" : undefined} onClick={() => goTo(starts[i])}>
                  {c.label} <span>{formatReadingTime(starts[i])}</span>
                </button>
              ))}
            </div>
          )}
          <span className="lalt-article-controls-gap" />
          <button type="button" className="lalt-article-round" aria-label={l.back} disabled={!active} onClick={() => audio.skip(-15)}>
            −15
          </button>
          <button type="button" className="lalt-article-round" aria-label={l.forward} disabled={!active} onClick={() => audio.skip(15)}>
            +15
          </button>
          <button type="button" className="lalt-article-speed" aria-label={l.speed} onClick={() => audio.setRate(nextReadingSpeed(reading.rate))}>
            {formatReadingSpeed(reading.rate, lang)}
          </button>
        </div>

        <label className="lalt-article-follow">
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
          {l.follow}
        </label>

        {ended && (
          <div className="lalt-article-ended">
            <span>{l.ended}</span>
            {next && <a href={next.href}>{next.label} ↓</a>}
            <button type="button" onClick={replay}>
              {l.replay}
            </button>
          </div>
        )}
      </section>

      {floating && offscreen && active && !ended && (
        <div className="lalt-article-mini" role="region" aria-label={l.region}>
          {playButton(true)}
          <div className="lalt-article-mini-text">
            <span>{current >= 0 ? chapters[current].label : l.listen}</span>
            <span>{duration ? `${l.remaining} ${formatReadingTime(remaining)}` : l.reading}</span>
          </div>
          <button type="button" className="lalt-article-speed" aria-label={l.speed} onClick={() => audio.setRate(nextReadingSpeed(reading.rate))}>
            {formatReadingSpeed(reading.rate, lang)}
          </button>
          {track(true)}
        </div>
      )}
    </>
  );
}

function lastIndexAtOrBefore(starts: number[], position: number): number {
  let found = -1;
  for (let i = 0; i < starts.length; i++) if (starts[i] <= position + 0.25) found = i;
  return found;
}

function PlayIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M7 4.5v15l13-7.5z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="4.5" width="4" height="15" rx="1" />
      <rect x="14" y="4.5" width="4" height="15" rx="1" />
    </svg>
  );
}

export function ArticleProse({ html, className }: { html: string; className?: string }) {
  return <div className={className ? `lalt-article ${className}` : "lalt-article"} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Article({
  title,
  html,
  children,
  audio,
  audioLabels,
  lang = "fr",
  translations,
  className,
}: {
  title?: ReactNode;
  html?: string;
  children?: ReactNode;
  audio?: ArticleAudio;
  audioLabels?: ArticleAudioLabels;
  lang?: string;
  translations?: ArticleTranslation[];
  className?: string;
}) {
  const article = useRef<HTMLElement>(null);
  return (
    <article ref={article} lang={lang} className={className ? `lalt-article-page ${className}` : "lalt-article-page"}>
      {title && <h1 className="lalt-article-title">{title}</h1>}
      {translations && translations.length > 0 && (
        <nav className="lalt-article-translations">
          {translations.map((t) => (
            <a key={t.lang} href={t.href} lang={t.lang} hrefLang={t.lang}>
              {t.label}
            </a>
          ))}
        </nav>
      )}
      {audio && <ArticlePlayer audio={audio} article={article} lang={lang} labels={audioLabels} />}
      {html === undefined ? <div className="lalt-article">{children}</div> : <ArticleProse html={html} />}
    </article>
  );
}
