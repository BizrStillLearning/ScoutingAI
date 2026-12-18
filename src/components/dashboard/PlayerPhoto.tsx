"use client";

import React, { useState } from "react";
import type { CleanPlayerRow } from "@/lib/analytics/types";
import photosJson from "../../../data/player_photos.json";

interface PlayerPhotoInfo {
  src: string;
  page: string;
  author: string;
  license: string;
}

const PHOTOS: Partial<Record<string, PlayerPhotoInfo>> = photosJson;

/** Free-licensed photo, or a drawn player when there is none or it fails to load. */
export function PlayerPhoto({
  player,
  className,
  alt = "",
}: {
  player?: CleanPlayerRow;
  className: string;
  alt?: string;
}) {
  const photo = player && PHOTOS[player.understat_id];
  const [failedSrc, setFailedSrc] = useState("");

  if (photo && photo.src !== failedSrc) {
    return (
      <img
        src={photo.src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(photo.src)}
        className={`shrink-0 bg-blue-100 object-cover object-[50%_20%] ${className}`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      role={alt ? "img" : undefined}
      aria-label={alt ? `Ilustrasi, foto ${alt} belum tersedia` : undefined}
      aria-hidden={alt ? undefined : true}
      className={`shrink-0 bg-blue-100 ${className}`}
    >
      <path fill="#1d4ed8" d="M14 100c0-24 14-36 36-36s36 12 36 36z" />
      <path fill="#fff" d="M39 65q11 13 22 0l-3-2H42z" />
      <path fill="#b98563" d="M43 54h14v11q-7 7-14 0z" />
      <circle cx="50" cy="40" r="19" fill="#c9966f" />
      <path fill="#292524" d="M30 39c-3-27 43-27 40 0-4-10-10-12-20-12s-16 2-20 12z" />
    </svg>
  );
}

export function PhotoCredit({ player }: { player: CleanPlayerRow }) {
  const photo = PHOTOS[player.understat_id];
  if (!photo) {
    return (
      <p className="text-xs text-slate-600">Gambar ilustrasi, foto belum tersedia.</p>
    );
  }
  return (
    <p className="text-xs text-slate-600">
      Foto:{" "}
      <a href={photo.page} target="_blank" rel="noreferrer" className="underline">
        {photo.author}
      </a>{" "}
      ({photo.license})
    </p>
  );
}
