import React from 'react';
// @ts-ignore react-dom has no bundled types here; it is only ever loaded on the web
import { createPortal } from 'react-dom';
/**
 * Web: renders children directly under <body>. Every React Native view is its own stacking layer on
 * the web, so a full-screen overlay nested inside the app can never sit above a sheet (which is
 * mounted at body level); mounting it at body level with a higher z-index can.
 */
export function BodyPortal({ children }: { children: React.ReactNode }) {
  if (typeof document === 'undefined') return <>{children}</>;
  return createPortal(children, document.body);
}
