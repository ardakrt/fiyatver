'use client';

import { useState } from 'react';
import { isAppHydrated } from '@/lib/route-transition';

export default function Template({ children }: { children: React.ReactNode }) {
  const [entering, setEntering] = useState(() => isAppHydrated());

  return (
    <div
      className={entering ? 'fv-route-stage fv-route-stage--enter' : 'fv-route-stage'}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) {
          setEntering(false);
        }
      }}
    >
      {children}
    </div>
  );
}
