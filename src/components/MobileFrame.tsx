import React from 'react';

export default function MobileFrame({ children }: { children: React.ReactNode }) {
  return <div className="page-background"><div className="app-width">{children}</div></div>;
}
