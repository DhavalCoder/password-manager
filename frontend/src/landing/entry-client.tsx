import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import '../index.css';
import './landing.css';
import { LandingPage } from './LandingPage';
import { dismissLoader } from './loader';

export function mountLanding(root: HTMLElement) {
  const tree = <StrictMode><LandingPage /></StrictMode>;
  // Production HTML is prerendered inside <div data-prerendered>: hydrate that.
  // In dev the root is empty, so render normally.
  const prerendered = root.querySelector<HTMLElement>(':scope > [data-prerendered]');
  if (prerendered) hydrateRoot(prerendered, tree);
  else createRoot(root).render(tree);
  dismissLoader();
}
