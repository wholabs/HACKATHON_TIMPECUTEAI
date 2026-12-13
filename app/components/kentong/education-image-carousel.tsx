"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export type EducationCarouselImage = {
  id: string;
  src: string;
};

export function EducationImageCarousel({
  images,
  alt,
  className,
  sizes,
  fit = "cover",
  naturalAspectRatio = false,
}: {
  images: EducationCarouselImage[];
  alt: string;
  className: string;
  sizes: string;
  fit?: "cover" | "contain";
  naturalAspectRatio?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [aspectRatios, setAspectRatios] = useState<Record<string, number>>({});

  useEffect(() => {
    if (
      images.length < 2 ||
      paused ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const timer = window.setTimeout(
      () => setIndex((current) => (current + 1) % images.length),
      4000,
    );
    return () => window.clearTimeout(timer);
  }, [images.length, index, paused]);

  if (images.length === 0) return null;

  const activeIndex = index % images.length;
  const image = images[activeIndex];

  return (
    <div
      aria-label="Galeri gambar artikel"
      aria-roledescription="carousel"
      className={`relative overflow-hidden ${className}`}
      onBlur={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      role="group"
      style={
        naturalAspectRatio
          ? { aspectRatio: aspectRatios[image.id] ?? "16 / 9" }
          : undefined
      }
    >
      <div className="education-carousel__slide absolute inset-0" key={image.id}>
        <Image
          alt={alt}
          className={fit === "contain" ? "object-contain" : "object-cover"}
          fill
          onLoad={(event) => {
            if (!naturalAspectRatio) return;
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (!naturalWidth || !naturalHeight) return;
            const ratio = naturalWidth / naturalHeight;
            setAspectRatios((current) =>
              current[image.id] === ratio
                ? current
                : { ...current, [image.id]: ratio },
            );
          }}
          sizes={sizes}
          src={image.src}
          unoptimized
        />
      </div>
      {images.length > 1 && (
        <div
          aria-label="Kontrol galeri"
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1 rounded-full bg-[#14243B]/40 p-1 text-white/90 shadow-sm backdrop-blur-sm transition-opacity duration-300 hover:bg-[#14243B]/60 hover:text-white focus-within:bg-[#14243B]/60 focus-within:text-white"
        >
          <button
            aria-label="Gambar sebelumnya"
            className="flex size-7 items-center justify-center rounded-full text-[20px] leading-none transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            onClick={() =>
              setIndex((activeIndex + images.length - 1) % images.length)
            }
            type="button"
          >
            <span aria-hidden="true">‹</span>
          </button>
          <button
            aria-label="Gambar berikutnya"
            className="flex size-7 items-center justify-center rounded-full text-[20px] leading-none transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            onClick={() => setIndex((activeIndex + 1) % images.length)}
            type="button"
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>
      )}
      {images.length > 1 && (
        <span
          aria-live="off"
          className="absolute bottom-4 right-[5.5rem] z-10 rounded-full bg-[#14243B]/35 px-2 py-1 text-[10px] font-semibold text-white/90 backdrop-blur-sm"
        >
            {activeIndex + 1}/{images.length}
        </span>
      )}
    </div>
  );
}
