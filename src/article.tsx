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
  next,
  floating = true,
}: {
  audio: ArticleAudio;
  article: RefObject<HTMLElement | null>;
  lang?: string;
  labels?: ArticleAudioLabels;
  chapters?: ArticleChapter[];
  next?: { label: string; href: string };
  floating?: boolean;
}) {
  const l = { ...labelsFor(lang), ...labels };
  const reading = useSyncExternalStore(audio.subscribe, audio.getSnapshot, audio.getSnapshot);
  const [follow, setFollow] = useState(true);
  const [offscreen, setOffscreen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const pendingSeek = useRef<number | null>(null);

  useEffect(() => () => audio.stop(), [audio]);
  useEffect(() => createReadAlong(audio, () => article.current, { follow }), [audio, article, follow]);
  useEffect(() => {
    const el = anchor.current;
    if (!floating || !el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting && entry.boundingClientRect.top < 0));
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

  const goTo = (seconds: number) => {
    if (active) {
      audio.seek(seconds);
      if (!playing) audio.toggle();
    } else {
      pendingSeek.current = seconds;
      audio.toggle();
    }
  };
  const play = () => (ended ? goTo(0) : audio.toggle());

  const title = ended
    ? l.ended
    : active && current >= 0
      ? chapters[current].label
      : active
        ? l.listen
        : `${l.listen} · ${estimate} ${l.minutes}`;
  const detail = ended
    ? null
    : active
      ? duration
        ? `${l.remaining} ${formatReadingTime(remaining)}`
        : l.reading
      : chapters.length > 1
        ? chapters.map((c) => c.label).join(" → ")
        : null;

  const segments = (chapters.length > 0 ? starts : [0]).map((start, i, all) => {
    const end = i + 1 < all.length ? all[i + 1] : total;
    const span = Math.max(end - start, 0.001);
    return { start, weight: span, fill: Math.min(1, Math.max(0, (reading.position - start) / span)), label: chapters[i]?.label ?? l.listen };
  });

  const bar = (docked: boolean) => (
    <section
      className={docked ? "lalt-article-player lalt-article-player-docked" : "lalt-article-player"}
      aria-label={l.region}
      data-state={reading.state}
    >
      <button type="button" className="lalt-article-play" aria-label={playing ? l.pause : l.play} onClick={play}>
        {reading.state === "loading" ? <span aria-hidden="true" className="lalt-article-spinner" /> : playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div className="lalt-article-player-text">
        <span className="lalt-article-player-title">{title}</span>
        {detail && <span className="lalt-article-player-detail">{detail}</span>}
      </div>
      <div className="lalt-article-player-actions">
        {ended ? (
          <>
            {next && <a href={next.href}>{next.label} ↓</a>}
            <button type="button" className="lalt-article-pill" onClick={() => goTo(0)}>
              {l.replay}
            </button>
          </>
        ) : (
          <>
            {active && (
              <>
                <button type="button" className="lalt-article-round lalt-article-wide-only" aria-label={l.back} onClick={() => audio.skip(-15)}>
                  −15
                </button>
                <button type="button" className="lalt-article-round lalt-article-wide-only" aria-label={l.forward} onClick={() => audio.skip(15)}>
                  +15
                </button>
                <button
                  type="button"
                  className="lalt-article-round"
                  aria-label={l.follow}
                  title={l.follow}
                  aria-pressed={follow}
                  onClick={() => setFollow((f) => !f)}
                >
                  <FollowIcon />
                </button>
              </>
            )}
            <button type="button" className="lalt-article-pill" aria-label={l.speed} onClick={() => audio.setRate(nextReadingSpeed(reading.rate))}>
              {formatReadingSpeed(reading.rate, lang)}
            </button>
          </>
        )}
      </div>
      <div className="lalt-article-segments" role="group" aria-label={l.chapters}>
        {segments.map((s, i) => (
          <button
            key={i}
            type="button"
            style={{ flexGrow: s.weight }}
            aria-label={`${s.label} · ${formatReadingTime(s.start)}`}
            title={`${s.label} · ${formatReadingTime(s.start)}`}
            aria-current={i === current ? "true" : undefined}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const ratio = box.width > 0 ? Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) : 0;
              goTo(s.start + ratio * s.weight);
            }}
          >
            <span style={{ width: `${s.fill * 100}%` }} />
          </button>
        ))}
      </div>
    </section>
  );

  return (
    <>
      <div ref={anchor}>{bar(false)}</div>
      {floating && offscreen && active && !ended && bar(true)}
    </>
  );
}

function FollowIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 6h16M4 12h10M4 18h7" />
      <path d="M18 14v6m0 0-2.5-2.5M18 20l2.5-2.5" />
    </svg>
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
