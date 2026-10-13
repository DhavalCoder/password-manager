
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('https://vaultguru.vercel.app');
  
  try {
    await page.waitForSelector('input[type=\email\]', { timeout: 5000 });
    const emailVal = await page.inputValue('input[type=\email\]');
    console.log('Email value on live site:', emailVal === '' ? '<EMPTY>' : emailVal);
  } catch (e) {
    console.log('Could not find input - probably hit Vercel SSO protection screen');
  }
  
  await browser.close();
})();

