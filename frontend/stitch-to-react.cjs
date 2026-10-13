const fs = require('fs');
const path = require('path');

const stitchDir = path.join('..', 'stitch_temp');
const codeHtmlPath = path.join(stitchDir, 'code.html');

let html = fs.readFileSync(codeHtmlPath, 'utf8');

// 1. Extract Tailwind Config
const twMatch = html.match(/tailwind\.config\s*=\s*(\{.*?\});/s) || html.match(/tailwind\.config\s*=\s*(\{.*?\}\s*\}?\s*\}?\s*\})\s*<\/script>/s);
let twConfigStr = '';
if (twMatch) {
  twConfigStr = twMatch[1];
}

if (twConfigStr) {
  // We need to merge this into the existing tailwind.config.js
  // Let's just create a new tailwind.config.js that extends the existing one with these new properties.
  // Actually, let's just parse it and inject the extend object.
  const evalFunc = new Function('return ' + twConfigStr);
  const newTwConfig = evalFunc();
  
  const existingTwPath = path.join(__dirname, 'tailwind.config.js');
  let existingTw = fs.readFileSync(existingTwPath, 'utf8');
  
  // Just inject the new config's extend properties into the existing config's extend object
  // It's safer to overwrite the file but keep the plugins
  
  const finalTw = `/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    './pages/**/*.{ts,tsx,html}',
    './components/**/*.{ts,tsx,html}',
    './app/**/*.{ts,tsx,html}',
    './src/**/*.{ts,tsx,html}',
  ],
  theme: {
    extend: ${JSON.stringify(newTwConfig.theme.extend, null, 4)}
  },
  plugins: [],
}
`;
  fs.writeFileSync(existingTwPath, finalTw);
  console.log('Updated tailwind.config.js');
}

// 2. Extract Body and Convert to JSX
const bodyMatch = html.match(/<body[^>]*>(.*?)<\/body>/s);
let bodyHtml = bodyMatch ? bodyMatch[1] : html;

// Strip <script> and <style> tags completely from body
bodyHtml = bodyHtml.replace(/<script[\s\S]*?<\/script>/gi, '');
bodyHtml = bodyHtml.replace(/<style[\s\S]*?<\/style>/gi, '');

const bodyClassMatch = html.match(/<body class="([^"]+)"/);
const bodyClass = bodyClassMatch ? bodyClassMatch[1] : '';

// JSX Conversions
let jsx = bodyHtml
  .replace(/class=/g, 'className=')
  .replace(/viewbox=/g, 'viewBox=')
  .replace(/stroke-width=/g, 'strokeWidth=')
  .replace(/stroke-dasharray=/g, 'strokeDasharray=')
  .replace(/stroke-dashoffset=/g, 'strokeDashoffset=')
  .replace(/stroke-linecap=/g, 'strokeLinecap=')
  .replace(/<!--[\s\S]*?-->/g, '') // remove comments
  // Fix void elements (img, input, br, hr)
  .replace(/<(img|input|br|hr)([^>]*?)(?<!\/)>/g, '<$1$2 />');


const landingTsx = `import React from 'react';
import { ReactLenis } from 'lenis/react';
import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <ReactLenis root>
      <div className="${bodyClass}">
        ${jsx}
      </div>
    </ReactLenis>
  );
}
`;

// Replace all links starting with # to just Link or <a>. Wait, a standard Landing page has a button to go to Dashboard/Login.
// The code has "Enter your vault" button.
const finalJsx = landingTsx
  .replace(/href="#demo-section"/g, 'href="/login"')
  .replace(/<a /g, '<Link ')
  .replace(/<\/a>/g, '</Link>')
  .replace(/href="/g, 'to="'); // fix links

fs.writeFileSync(path.join(__dirname, 'src', 'pages', 'Landing.tsx'), finalJsx);
console.log('Updated Landing.tsx');
