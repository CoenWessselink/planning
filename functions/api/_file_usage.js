// While rolling out 9125, ordinary documents remain usable on pre-4D databases.
// Only the two constant names below can become part of a SQL statement.
export async function storageSource(db) {
  const columns=await db.prepare('PRAGMA table_info(cws_storage_usage)').all();
  return columns.results?.length ? 'cws_storage_usage' : 'cws_files';
}
export async function companyStorage(db,id) {
  const source=await storageSource(db);
  return db.prepare(`SELECT COALESCE(SUM(size_bytes),0) AS bytes FROM ${source} WHERE company_id=?`).bind(id).first();
}
