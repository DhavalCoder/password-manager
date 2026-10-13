const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

async function run() {
  const baseDir = path.join('..', 'VaultGuru_Visual_Archive', 'screenshots');
  
  const dirs = [
    path.join(baseDir, 'welcome', 'desktop'),
    path.join(baseDir, 'welcome', 'mobile'),
    path.join(baseDir, 'login', 'desktop'),
    path.join(baseDir, 'login', 'mobile'),
    path.join(baseDir, 'admin', 'desktop'),
    path.join(baseDir, 'admin', 'mobile')
  ];

  dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));

  console.log('Launching browser...');
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();

  // ==========================================
  // 1. WELCOME / MARKETING PAGE
  // ==========================================
  console.log('Capturing Welcome Page...');
  await page.goto('https://valutguru.web.app/');
  await page.waitForTimeout(3000);

  // Desktop
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(dirs[0], 'Welcome_Full_Page.png'), fullPage: true });
  await page.screenshot({ path: path.join(dirs[0], 'Welcome_Hero.png'), fullPage: false });

  // Mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(dirs[1], 'Welcome_Full_Page.png'), fullPage: true });
  await page.screenshot({ path: path.join(dirs[1], 'Welcome_Hero.png'), fullPage: false });

  // ==========================================
  // 2. LOGIN PAGE
  // ==========================================
  console.log('Capturing Login Page...');
  await page.goto('https://valutguru.web.app/login');
  await page.waitForTimeout(2000);

  // Desktop
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(dirs[2], 'Login_Normal.png') });
  
  // Trigger Error State
  await page.click('button[type="submit"]'); // empty submit
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(dirs[2], 'Login_Error.png') });

  // Mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(dirs[3], 'Login_Normal.png') });

  // ==========================================
  // 3. ADMIN CONSOLE
  // ==========================================
  console.log('Logging in to capture Admin Console...');
  await page.setViewportSize({ width: 1440, height: 900 });
  // Clean reload to remove error state
  await page.goto('https://valutguru.web.app/login');
  await page.waitForTimeout(1000);
  
  await page.fill('input[type="email"]', 'admin_e2e_20261008_1@example.com');
  await page.fill('input[type="password"]', 'StrongPassword123!');
  await page.click('button:has-text("Unlock Vault")');
  await page.waitForTimeout(5000); // wait for dashboard

  console.log('Navigating to Admin...');
  await page.goto('https://valutguru.web.app/admin');
  await page.waitForTimeout(3000);

  // Helper to capture admin tabs
  async function captureAdminTabs(viewport, width, height, isMobile) {
    const dDir = isMobile ? dirs[5] : dirs[4];
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(1000);

    // Tab 1: Directory & Roles
    await page.screenshot({ path: path.join(dDir, 'Admin_Directory.png') });

    // Tab 2: Credential Access
    const secTab = await page.$('button:has-text("Credential Access")');
    if (secTab) {
      await secTab.click();
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(dDir, 'Admin_Credential_Access.png') });
    }

    // Tab 3: Audit Logs
    const auditTab = await page.$('button:has-text("Audit Logs")');
    if (auditTab) {
      await auditTab.click();
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(dDir, 'Admin_Audit_Logs.png') });
    }

    // Reset to Directory
    const dirTab = await page.$('button:has-text("Directory & Roles")');
    if (dirTab) {
      await dirTab.click();
      await page.waitForTimeout(1000);
    }
  }

  // Admin Desktop
  await captureAdminTabs('Desktop', 1440, 900, false);
  
  // Admin Mobile
  await captureAdminTabs('Mobile', 390, 844, true);

  console.log('Done capturing.');
  await browser.close();
}

run().catch(console.error);
