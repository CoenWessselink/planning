import { requireCompanyContext } from '../_tenancy.js';
import { assertSameOrigin, errorResponse, json, optionsResponse } from '../_shared.js';
import { assertDayPlanningShape, readJsonBody } from '../_validation.js';
import { readActiveState } from '../_state_storage.js';
import { checkSource, requireReleaseAccess } from '../_release_evidence.js';

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request, context.env);
    const ctx = await requireCompanyContext(context, { requireExpectedCompany: true });
    requireReleaseAccess(ctx);
    const { projectId, ganttTaskId, date, startTime, endTime, requirement } = await readJsonBody(context.request, 24000);
    const row = { id: 'preview', dayPlanningVersion: 1, projectId, ganttTaskId, date, startTime, endTime, requirements: [requirement] };
    assertDayPlanningShape(row);
    const { state } = await readActiveState(ctx.db, { recover: false });
    const check = await checkSource(context.env, ctx, state || {}, row, requirement);
    return json({ ok: true, ...check });
  } catch (error) { return errorResponse(error); }
}

export function onRequestOptions() { return optionsResponse('POST,OPTIONS'); }
export function onRequest() { return json({ ok: false }, 405, { Allow: 'POST,OPTIONS' }); }
