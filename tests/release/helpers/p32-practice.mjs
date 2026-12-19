// Manual sessions only. Start the isolated local server as shown in docs/P32_GEBRUIKSPROEF.md.
import {chromium} from '@playwright/test';
import {openPracticeBoard} from './p32-planboard.mjs';

const baseURL = 'http://127.0.0.1:9561';
const check = process.argv.includes('--check');
const browser = await chromium.launch({
  headless: check,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined
});
try {
  const context = await browser.newContext({
    baseURL, locale: 'nl-NL', viewport: {width: 1440, height: 1000}
  });
  // Restrict both the session and its simulated identity to the local exercise.
  await context.route('**/*', route => {
    const req = route.request();
    if (new URL(req.url()).origin !== baseURL) return route.abort();
    return route.continue({headers: {...req.headers(), 'X-CWS-Local-User-Email': 'local-admin@cws.test'}});
  });
  const page = await context.newPage();
  const {frame} = await openPracticeBoard({page, context, baseURL});
  await frame.getByText('Vrij -4 mensuren', {exact: true}).waitFor();
  console.log('De oefenplanning is klaar. Sluit het browservenster na de proef.');
  if (!check) await page.waitForEvent('close', {timeout: 0});
} finally {
  await browser.close();
}
