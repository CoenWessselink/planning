// These test users may also belong to companies created by earlier browser tests.
export async function internalCompanyStorage({baseURL}, use) {
  const {hostname, protocol} = new URL(baseURL);
  await use({
    cookies: [{
      name: 'cws_company', value: 'internal', domain: hostname, path: '/',
      expires: -1, httpOnly: true, secure: protocol === 'https:', sameSite: 'Lax'
    }],
    origins: []
  });
}
