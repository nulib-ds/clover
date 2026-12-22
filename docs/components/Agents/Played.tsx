"use client";

import React, { useRef } from "react";

import { usePlay } from "./usePlay";

/**
 * A conversation that plays as it comes into view (`usePlay`), on its own or in a list,
 * once the page shows it (`live`).
 */
export function Played({
  as = "div",
  id,
  className,
  live = true,
  children,
}: {
  as?: "div" | "li";
  id?: string;
  className?: string;
  live?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  usePlay(ref, live);
  return React.createElement(as, { ref, id, className }, children);
}
