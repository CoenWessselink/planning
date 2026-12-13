import {request as playwrightRequest} from '@playwright/test';

// Each test gets a new browser and seeds its own schedule. Reset just the shared local
// fixture identity's two display records as well. Other companies and users are untouched.
async function resetFixtureLayout(baseURL) {
  if(!baseURL||baseURL!==process.env.CWS_TEST_BASE_URL||new URL(baseURL).hostname!=='127.0.0.1')return;
  const client=await playwrightRequest.newContext({baseURL,extraHTTPHeaders:{
    Origin:baseURL,'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Cookie:'cws_company=internal'
  }});
  try {
    for(const screen of ['gantt-appearance','capacity-appearance']){
      const path='/api/preferences?screen='+screen;
      const response=await client.get(path);
      if(!response.ok())throw Error('Local layout setup '+response.status());
      const {version,settings}=await response.json();
      if(!Object.keys(settings).length)continue;
      const reset=await client.put(path,{data:{settings:{},version}});
      if(!reset.ok())throw Error('Local layout reset '+reset.status());
    }
  }finally{await client.dispose();}
}
// These test users may also belong to companies created by earlier browser tests.
export async function internalCompanyStorage({baseURL}, use) {
  await resetFixtureLayout(baseURL);
  const {hostname, protocol} = new URL(baseURL);
  await use({
    cookies: [{
      name: 'cws_company', value: 'internal', domain: hostname, path: '/',
      expires: -1, httpOnly: true, secure: protocol === 'https:', sameSite: 'Lax'
    }],
    origins: []
  });
}
