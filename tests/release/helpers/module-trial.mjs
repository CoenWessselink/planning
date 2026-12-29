import {expect} from '@playwright/test';

// New companies start with Gantt only. Exercise each optional module through
// its real local trial endpoint, using the owner before switching to a planner.
export async function startModuleTrial(request, headers, company, moduleId) {
  expect(new URL(headers.Origin).hostname).toBe('127.0.0.1');
  expect(company.planKey).toBe('gantt-trial');
  expect(company.moduleIds).not.toContain(moduleId);
  const result = await request.post('/api/billing/modules', {
    headers: {...headers, 'X-CWS-Company': company.id, Cookie: 'cws_company=' + company.id},
    data: {action: 'trial', moduleId}
  });
  expect(result.ok(), await result.text()).toBe(true);
  const {modules} = await result.json();
  expect(modules[moduleId]).toMatchObject({active: true, included: false, canTrial: false});
}
