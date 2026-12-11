// Detects "migration not applied yet" errors from Postgres / PostgREST.

export function isMissingTableError(error, table) {
  if (!error) return false
  const code = String(error.code || '')
  if (code === '42P01' || code === 'PGRST205') return true
  const text = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`
  return (!table || text.includes(table)) && /(does not exist|could not find the table|schema cache)/i.test(text)
}

export function isMissingColumnError(error, columns = []) {
  if (!error) return false
  const code = String(error.code || '')
  const text = `${error.message || ''} ${error.details || ''}`
  const mentions = !columns.length || columns.some((column) => text.includes(column))
  if (code === '42703' || code === 'PGRST204') return mentions
  return mentions && /column .* (does not exist|could not find)|could not find the .* column/i.test(text)
}

export const MIGRATIONS = {
  inquiryInbox: 'db/setup-inquiry-inbox.sql',
  propertyStatusEvents: 'db/setup-property-status-events.sql',
  availabilityImports: 'db/setup-availability-imports.sql'
}

export function missingMigrationMessage(file) {
  return `Chybí databázová migrace ${file}`
}
