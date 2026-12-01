import { supabase } from './lib/supabase'

const CLEANUP_KEY = 'blue-line-demo-data-cleanup-v1'
let running: Promise<void> | null = null

type IdRow = { id: string }

async function getIds(table: string, column: string, pattern: string): Promise<string[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from(table).select('id').ilike(column, pattern)
  if (error) throw error
  return ((data ?? []) as IdRow[]).map(row => row.id)
}

async function removeRows(table: string, ids: string[]) {
  if (!supabase || !ids.length) return
  const { error } = await supabase.from(table).delete().in('id', ids)
  if (error) throw error
}

export function cleanupDemoData(): Promise<void> {
  if (!supabase || localStorage.getItem(CLEANUP_KEY) === 'done') return Promise.resolve()
  if (running) return running

  running = (async () => {
    const client = supabase!

    const [demoCases, demoCompanies, demoEmployees, demoIndividuals, demoFlights] = await Promise.all([
      getIds('visa_cases', 'customer_full_name', 'DEMO%'),
      getIds('companies', 'name', 'DEMO%'),
      getIds('company_employees', 'full_name', 'DEMO%'),
      getIds('individual_customers', 'full_name', 'DEMO%'),
      getIds('flight_tickets', 'passenger_name', 'DEMO%')
    ])

    const { data: demoCustomers, error: customersError } = await client
      .from('document_customers').select('id').ilike('full_name', 'DEMO%')
    if (customersError) throw customersError
    const customerIds = (demoCustomers ?? []).map(row => row.id as string)

    const { data: demoFiles, error: filesError } = await client
      .from('document_files')
      .select('id,storage_bucket,storage_path')
      .or('source_app.eq.DEMO Seeder,file_name.ilike.DEMO-%')
    if (filesError) throw filesError

    const fileRows = (demoFiles ?? []) as { id: string; storage_bucket: string; storage_path: string }[]
    const fileIds = fileRows.map(row => row.id)
    const grouped = new Map<string, string[]>()
    for (const file of fileRows) {
      const paths = grouped.get(file.storage_bucket) ?? []
      paths.push(file.storage_path)
      grouped.set(file.storage_bucket, paths)
    }

    // Remove the actual stored objects before deleting their metadata.
    for (const [bucket, paths] of grouped) {
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await client.storage.from(bucket).remove(paths.slice(i, i + 100))
        if (error) throw error
      }
    }

    let demoActivityIds: string[] = []
    if (demoCases.length) {
      const { data, error } = await client.from('activity_logs').select('id').in('case_id', demoCases)
      if (error) throw error
      demoActivityIds = (data ?? []).map(row => String(row.id))
    }

    if (customerIds.length) {
      const { error } = await client.from('document_activity').delete().in('customer_id', customerIds)
      if (error) throw error
    }
    if (fileIds.length) {
      const { error } = await client.from('document_activity').delete().in('file_id', fileIds)
      if (error) throw error
      await removeRows('document_files', fileIds)
    }
    await removeRows('document_customers', customerIds)
    if (demoActivityIds.length) {
      const { error } = await client.from('activity_logs').delete().in('id', demoActivityIds.map(Number))
      if (error) throw error
    }

    await removeRows('flight_tickets', demoFlights)
    await removeRows('visa_cases', demoCases)
    await removeRows('individual_customers', demoIndividuals)
    await removeRows('company_employees', demoEmployees)
    await removeRows('companies', demoCompanies)

    // Clear only audit-feed entries whose entity IDs belong to the removed demo records.
    const auditTargets: [string, string[]][] = [
      ['visa_cases', demoCases],
      ['companies', demoCompanies],
      ['company_employees', demoEmployees],
      ['individual_customers', demoIndividuals],
      ['flight_tickets', demoFlights],
      ['activity_logs', demoActivityIds]
    ]
    for (const [entityType, ids] of auditTargets) {
      if (!ids.length) continue
      const { error } = await client.from('employee_activity').delete().eq('entity_type', entityType).in('entity_id', ids)
      if (error) throw error
    }

    localStorage.setItem(CLEANUP_KEY, 'done')
  })().catch(error => {
    running = null
    throw error
  })

  return running
}
