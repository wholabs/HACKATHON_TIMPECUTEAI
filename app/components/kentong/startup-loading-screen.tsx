"use client";

import { useEffect, useRef, useState } from "react";

const TARGET_VIDEO_DURATION_SECONDS = 7;

export function StartupLoadingScreen({
  onAnimationComplete,
}: {
  onAnimationComplete: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playbackError, setPlaybackError] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReducedMotion(true);
      onAnimationComplete();
      return;
    }

    const startPlayback = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        video.playbackRate = video.duration / TARGET_VIDEO_DURATION_SECONDS;
      }

      void video.play().catch(() => {
        setPlaybackError(true);
        onAnimationComplete();
      });
    };

    if (video.readyState >= 1) {
      startPlayback();
      return;
    }

    video.addEventListener("loadedmetadata", startPlayback, { once: true });
    return () => video.removeEventListener("loadedmetadata", startPlayback);
  }, [onAnimationComplete]);

  return (
    <main
      aria-label="Memuat KENTONG"
      className="kentong-phone kentong-startup"
      role="status"
    >
      <div className="kentong-startup__content">
        <video
          aria-hidden="true"
          className="kentong-startup__video"
          muted
          onEnded={onAnimationComplete}
          onError={() => {
            setPlaybackError(true);
            onAnimationComplete();
          }}
          playsInline
          preload="auto"
          ref={videoRef}
          src="/api/startup-loading-video"
        />
        <p aria-live="polite" className="kentong-startup__status">
          {playbackError
            ? "Animasi loading tidak dapat diputar."
            : reducedMotion
              ? "Menyiapkan informasi kebencanaan."
              : "Menyiapkan informasi kebencanaan"}
          {!playbackError && !reducedMotion && (
            <span className="kentong-startup__dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
        </p>
      </div>
    </main>
  );
}
