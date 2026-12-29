import {defineConfig} from '@playwright/test';
const port=Number(process.env.CWS_TEST_WEBSITE_PORT||53221);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Use a non-privileged website test port');
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
export default defineConfig({
 testDir:'./tests/release/e2e',testMatch:['website-example-project.spec.mjs','website-customer-proof.spec.mjs'],workers:1,fullyParallel:false,timeout:60000,expect:{timeout:12000},forbidOnly:!!process.env.CI,reporter:[['list'],...(process.env.CI ? [['./tests/release/helpers/required-results.mjs']] : [])],outputDir:'playwright-artifacts/website-examples',
 webServer:{command:'npm run build:website && node scripts/serve.mjs --root=dist-website --port='+port,url:'http://127.0.0.1:'+port,reuseExistingServer:false,timeout:90000,env:{CWS_PUBLIC_ORIGIN:'https://www.cws-planning.com',CWS_APP_ORIGIN:'https://planning-cop.pages.dev',CWS_PUBLIC_INDEXING:'false'}},
 use:{baseURL:'http://127.0.0.1:'+port,browserName:'chromium',...(executablePath?{launchOptions:{executablePath}}:{}),trace:'retain-on-failure',screenshot:'only-on-failure'}
});
