"use client";

import { Pause, Play } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui";
import styles from "./login.module.css";

const WIDE = "(min-width: 64rem)";
const CALM = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const queries = [matchMedia(WIDE), matchMedia(CALM)];
  queries.forEach((query) => query.addEventListener("change", onChange));
  return () => queries.forEach((query) => query.removeEventListener("change", onChange));
}

/** Phones, reduced motion and data saving keep the photo and never download the video. */
function canPlay() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return matchMedia(WIDE).matches && !matchMedia(CALM).matches && !connection?.saveData;
}

/** A guayacán in bloom over Medellín. The photo is the first frame, so the video fades in unnoticed. */
export function Scene() {
  const video = useRef<HTMLVideoElement>(null);
  const isAllowed = useSyncExternalStore(subscribe, canPlay, () => false);
  const [isReady, setReady] = useState(false);
  const [isPaused, setPaused] = useState(false);

  function toggle() {
    setPaused(!isPaused);
    if (isPaused) void video.current?.play();
    else video.current?.pause();
  }

  return (
    <>
      <div className={styles.scene} aria-hidden>
        <picture>
          <source media={WIDE} srcSet="/media/guayacan-1.webp" />
          <img src="/media/guayacan-movil-1.webp" alt="" fetchPriority="high" />
        </picture>
        {isAllowed && (
          <video ref={video} autoPlay muted loop playsInline disablePictureInPicture tabIndex={-1} className={cx(isReady && styles.ready)} onPlaying={() => setReady(true)}>
            <source src="/media/guayacan-1.webm" type='video/webm; codecs="av01.0.08M.10"' />
            <source src="/media/guayacan-1.mp4" type="video/mp4" />
          </video>
        )}
        <i className={styles.near} />
        <i className={styles.middle} />
        <i className={styles.far} />
        <i className={styles.shade} />
      </div>
      {isAllowed && (
        <button type="button" onClick={toggle} aria-label={isPaused ? "Reproducir el video de fondo" : "Pausar el video de fondo"} className={styles.pause}>
          {isPaused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}
        </button>
      )}
    </>
  );
}
