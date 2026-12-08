import React from "react";

/**
 * A door's frame with an arrow leaving it: log out of the access service that let the
 * view show (IIIF Authorization Flow 2.0). Regular (40), as the controls beside it are,
 * its frame's corners those of the box `ExternalGlyph` draws.
 */
export const LogOutGlyph = () => (
  <path
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="40"
    d="M208 80h-80a48 48 0 0 0-48 48v256a48 48 0 0 0 48 48h80M224 256h208M352 176l80 80-80 80"
  />
);
