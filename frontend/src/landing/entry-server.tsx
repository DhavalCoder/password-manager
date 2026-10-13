// Build-time only: renders the landing page to static HTML (see scripts/prerender.mjs).
// Never hot-reloaded, so the fast-refresh export rule doesn't apply.
import { renderToString } from 'react-dom/server';
import { LandingPage } from './LandingPage';
import { FAQ, SITE } from './content';

// eslint-disable-next-line react-refresh/only-export-components
export const render = () => renderToString(<LandingPage />);
export { FAQ, SITE };
