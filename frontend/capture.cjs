const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROUTES = [
  { name: 'Dashboard', url: '/' },
  { name: 'Vaults', url: '/vaults' },
  { name: 'Inbox', url: '/inbox' },
  { name: 'Categories', url: '/categories' },
  { name: 'Users', url: '/users' },
  { name: 'Security', url: '/security' },
  { name: 'Settings', url: '/settings' },
  { name: 'Logs', url: '/logs' },
  { name: 'Admin', url: '/admin' }
];

async function run() {
  const baseDir = path.join('..', 'VaultGuru_Internal_UI_Archive', 'screenshots');
  const desktopDir = path.join(baseDir, 'desktop');
  const mobileDir = path.join(baseDir, 'mobile');
  const statesDir = path.join(baseDir, 'states');

  [desktopDir, mobileDir, statesDir].forEach(d => {
    fs.mkdirSync(d, { recursive: true });
  });

  console.log('Launching browser...');
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log('Logging in...');
  await page.goto('https://valutguru.web.app/login');
  
  // Fill login form
  await page.fill('input[type="email"]', 'admin_e2e_20261008_1@example.com');
  await page.fill('input[type="password"]', 'StrongPassword123!');
  await page.click('button:has-text("Unlock Vault")');
  
  // Wait for login to complete (wait for dashboard to load)
  await page.waitForTimeout(5000); 

  for (const route of ROUTES) {
    console.log(`Capturing ${route.name}...`);
    await page.goto(`https://valutguru.web.app${route.url}`);
    await page.waitForTimeout(3000); // let UI settle

    // Desktop
    await page.setViewportSize({ width: 1536, height: 730 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(desktopDir, `${route.name}.png`), fullPage: false });

    // Mobile
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(mobileDir, `${route.name}.png`), fullPage: false });
  }

  // Interactive States
  console.log('Capturing interactive states...');
  await page.setViewportSize({ width: 1536, height: 730 });
  await page.goto('https://valutguru.web.app/');
  await page.waitForTimeout(3000);
  
  // Add Credential form
  try {
    const addButton = await page.$('button:has-text("Add Password"), button:has-text("Add Credential"), button:has-text("New")');
    if (addButton) {
      await addButton.click();
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(statesDir, `Add_Credential_Form.png`) });
      // close it
      const closeBtn = await page.$('button:has-text("Cancel"), button:has-text("X")');
      if (closeBtn) await closeBtn.click();
    }
  } catch(e) { console.log('Could not capture Add form', e); }

  console.log('Done capturing.');
  await browser.close();
}

run().catch(console.error);
