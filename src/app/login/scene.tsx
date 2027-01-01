"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui";
import styles from "./login.module.css";

const WIDE = "(min-width: 64rem)";
const CALM = "(prefers-reduced-motion: reduce)";

/** In order of appearance: the tree, the app on a desk and the city at dusk. Each file is a seamless 8-second loop. */
const VIDEOS = ["guayacan", "system", "medellin"] as const;
const LOOP_MS = 8_000;
/** Two whole loops each, so the payment on the desk is never cut halfway. */
const TURN_MS = 2 * LOOP_MS;
/** Matches the dissolve in login.module.css. */
const DISSOLVE_MS = 2_000;

function subscribe(onChange: () => void) {
  const queries = [matchMedia(WIDE), matchMedia(CALM)];
  queries.forEach((query) => query.addEventListener("change", onChange));
  return () => queries.forEach((query) => query.removeEventListener("change", onChange));
}

/** Phones, reduced motion and data saving keep the photo and never download a video. */
function canPlay() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return matchMedia(WIDE).matches && !matchMedia(CALM).matches && !connection?.saveData;
}

/** Plays the videos in turns. Each one downloads halfway through the turn before its own. */
function Reel() {
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const [shown, setShown] = useState(-1);
  const [loaded, setLoaded] = useState(1);

  useEffect(() => {
    const next = (shown + 1) % VIDEOS.length;
    const showNext = () => {
      const video = videos.current[next];
      if (!video) return;
      video.currentTime = 0;
      // Resolves once it is really playing. Until then, or if it fails, the current one keeps looping.
      video.play().then(() => setShown(next), () => {});
    };
    if (shown < 0) showNext();
    const rest = setTimeout(() => videos.current.forEach((video, index) => index !== shown && shown >= 0 && video?.pause()), DISSOLVE_MS);
    const load = setTimeout(() => setLoaded((count) => Math.max(count, next + 1)), LOOP_MS);
    const turn = setInterval(() => document.hidden || showNext(), TURN_MS);
    return () => {
      clearTimeout(rest);
      clearTimeout(load);
      clearInterval(turn);
    };
  }, [shown]);

  return VIDEOS.slice(0, loaded).map((name, index) => (
    <video
      key={name}
      ref={(video) => {
        videos.current[index] = video;
      }}
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      tabIndex={-1}
      className={cx(styles[name], index === shown && styles.shown)}
    >
      <source src={`/media/${name}-1.webm`} type='video/webm; codecs="av01.0.08M.10"' />
      <source src={`/media/${name}-1.mp4`} type="video/mp4" />
    </video>
  ));
}

/** The photo is the first frame of the first video, so the video fades in unnoticed. */
export function Scene() {
  const isAllowed = useSyncExternalStore(subscribe, canPlay, () => false);

  return (
    <div className={styles.scene} aria-hidden>
      <picture>
        <source media={WIDE} srcSet="/media/guayacan-1.webp" />
        <img src="/media/guayacan-movil-1.webp" alt="" fetchPriority="high" />
      </picture>
      {isAllowed && <Reel />}
      <i className={styles.near} />
      <i className={styles.middle} />
      <i className={styles.far} />
      <i className={styles.shade} />
    </div>
  );
}
