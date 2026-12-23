import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { initSmoothScroll } from '../lib/smoothScroll';

export function SmoothScroll() {
  const { pathname } = useLocation();

  useEffect(() => initSmoothScroll(pathname), [pathname]);

  return null;
}
