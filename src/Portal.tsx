import React from 'react';
/** Phones: nothing to do, the native Modal already sits above everything. */
export function BodyPortal({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
