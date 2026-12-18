import { verifyReleaseChanges } from './_release_evidence.js';
import { materialStateAuthority } from './_material_authority.js';
import { authorizeModuleState } from './_module_scope.js';
import { errorResponse, json, STATE_KEY, tenantIdForDb, prepareAudit } from './_shared.js';
import { httpError } from './_validation.js';
import { readActiveState, readCommittedState, RETAIN_VERSIONS, writeStateCAS } from './_state_storage.js';
import { stateDifferences, recoveryMetrics } from './_state_diff.js';

const confirmation=company=>'HERSTEL '+String(company.name).toLocaleUpperCase('nl-NL');
export async function readRecovery(scope,request){
  try{
    const url=new URL(request.url);
    const current=await readActiveState(scope.db,{recover:false});
    const version=url.searchParams.get('version');
    if(version!==null){
      const chosen=await readCommittedState(scope.db,Number(version));
      const diff=stateDifferences(current.state||{},chosen.state,{limit:5000,maxValueLength:3000,maxBytes:500000});
      return json({ok:true,companyId:scope.tenantId,companyName:scope.company.name,currentVersion:current.version,chosenVersion:chosen.version,chosenAt:chosen.row.created_at,
        current:recoveryMetrics(current.state),after:recoveryMetrics(chosen.state),confirmation:confirmation(scope.company),...diff,
        scope:'Projecten, taken, resources, planningen en planninginstellingen. Gebruikersrechten, documenten en abonnementen blijven via hun eigen beheer beschikbaar.'});
    }
    const rows=(await scope.db.prepare('SELECT version,bytes,created_at,created_by FROM app_state_commits WHERE tenant_id=? AND state_key=? ORDER BY version DESC LIMIT ?').bind(tenantIdForDb(scope.db),STATE_KEY,RETAIN_VERSIONS).all()).results||[];
    return json({ok:true,companyId:scope.tenantId,companyName:scope.company.name,currentVersion:current.version,current:recoveryMetrics(current.state),retainedVersions:RETAIN_VERSIONS,
      items:rows.map(r=>({version:r.version,bytes:r.bytes,createdAt:r.created_at,createdBy:r.created_by,reason:'Automatisch bij opslaan',current:r.version===current.version}))});
  }catch(error){return errorResponse(error);}
}
export async function applyRecovery(context,scope,body,{auditMetadata={},authorityStatements=null}={}){
  try{
    const current=await readActiveState(scope.db,{recover:false});
    if(body.action==='export'){
      const id=crypto.randomUUID(),createdAt=new Date().toISOString(),expiresAt=new Date(Date.now()+30*60000).toISOString();
      await scope.db.batch([
        ...(authorityStatements?authorityStatements():[]),
        scope.db.prepare('INSERT INTO cws_recovery_exports(id,company_id,actor_email,state_version,checksum,created_at,expires_at) VALUES(?,?,?,?,?,?,?)').bind(id,scope.tenantId,scope.identity.email,current.version,current.checksum,createdAt,expiresAt),
        scope.db.prepare('DELETE FROM cws_recovery_exports WHERE company_id=? AND expires_at<?').bind(scope.tenantId,createdAt),
        prepareAudit(scope.db,scope.identity.email,'recovery_export_created',{version:current.version,checksum:current.checksum,...auditMetadata},'app_state',STATE_KEY)
      ]);
      return json({ok:true,exportId:id,version:current.version,filename:'cws-'+scope.tenantId+'-voor-herstel-v'+current.version+'.json',
        export:{format:'cws-company-planning-export-v1',companyId:scope.tenantId,companyName:scope.company.name,version:current.version,checksum:current.checksum,exportedAt:createdAt,state:current.state}});
    }
    if(body.action!=='restore')throw httpError('Onbekende herstelactie.',400,'RECOVERY_ACTION_INVALID');
    if(body.confirm!==confirmation(scope.company)||body.reviewed!==true)throw httpError('Bekijk de verschillen en bevestig met de volledige bedrijfsnaam.',400,'RECOVERY_CONFIRM_REQUIRED');
    if(Number(body.baseVersion)!==current.version)throw httpError('De planning is gewijzigd. Maak een nieuwe vergelijking en export.',409,'STATE_VERSION_CONFLICT');
    const receipt=await scope.db.prepare('SELECT * FROM cws_recovery_exports WHERE id=? AND company_id=? AND actor_email=?').bind(String(body.exportId||''),scope.tenantId,scope.identity.email).first();
    if(!receipt||receipt.used_at||receipt.state_version!==current.version||receipt.checksum!==current.checksum||Date.parse(receipt.expires_at)<Date.now())throw httpError('Maak eerst een actuele bedrijfsexport vanuit dit herstelvenster.',409,'RECOVERY_EXPORT_REQUIRED');
    const chosen=await readCommittedState(scope.db,Number(body.version));
    if(chosen.version===current.version)throw httpError('Dit is al de actuele planning.',409,'RECOVERY_ALREADY_CURRENT');
    const restored=authorizeModuleState(current.state||{},chosen.state,scope.user);
    // Keep the current audit trail; restoring business state cannot erase it.
    restored.auditLog=current.state?.auditLog||[];
    const materialAuthority=await materialStateAuthority(scope.db,current.state||{},restored);
    // Readiness checks and evidence audit remain identical. An authenticated
    // platform capability replaces only the company-membership SQL gate.
    const evidence=await verifyReleaseChanges(context.env,scope,current.state||{},restored,{guard:!authorityStatements});
    const result=await writeStateCAS(scope.db,{state:restored,baseVersion:current.version,email:scope.identity.email,
      atomicStatements:({state,version})=>[
        ...(authorityStatements?authorityStatements():[]),...materialAuthority(),...evidence(version),
        // A guarded UPSERT must touch exactly the pre-existing valid receipt.
        // If it vanished, expired or changed, its required company_id becomes
        // NULL and the constraint aborts the entire state transaction. A plain
        // UPDATE could silently affect zero rows after expiry cleanup.
        scope.db.prepare(`INSERT INTO cws_recovery_exports
          (id,company_id,actor_email,state_version,checksum,created_at,expires_at,used_at)
          VALUES(?,(SELECT company_id FROM cws_recovery_exports
            WHERE id=? AND company_id=? AND actor_email=? AND state_version=? AND checksum=?
              AND used_at IS NULL AND julianday(expires_at)>julianday('now')),
            ?,?,?,?,?,CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET used_at=excluded.used_at`)
          .bind(receipt.id,receipt.id,scope.tenantId,scope.identity.email,current.version,current.checksum,
            scope.identity.email,current.version,current.checksum,receipt.created_at,receipt.expires_at),
        prepareAudit(scope.db,scope.identity.email,'company_planning_restored',{baseVersion:current.version,restoredFrom:chosen.version,version,exportId:receipt.id,role:scope.user.role,...auditMetadata,...stateDifferences(current.state||{},state)},'app_state',STATE_KEY)
      ]
    });
    if(result.conflict)throw httpError('Een andere gebruiker heeft intussen opgeslagen. Herstel is niet toegepast.',409,'STATE_VERSION_CONFLICT');
    return json({ok:true,version:result.version,restoredFrom:chosen.version,metrics:recoveryMetrics(result.state)});
  }catch(error){
    if(authorityStatements&&/CWS_PROJECT_AUTHORITY_CHANGED/.test(String(error?.message)))return errorResponse(httpError('De doelomgeving is gewijzigd. Open het dossier en het herstelvoorbeeld opnieuw.',409,'PLATFORM_RECOVERY_CONTEXT_CHANGED'));
    if(/NOT NULL constraint failed:\s*cws_recovery_exports\.company_id/i.test(String(error?.message)))return errorResponse(httpError('De actuele export is verlopen of niet meer beschikbaar. Maak opnieuw een export.',409,'RECOVERY_EXPORT_REQUIRED'));
    return errorResponse(error);
  }
}
