import assert from 'node:assert/strict'

// Someone unsubscribed in Mailchimp must get email DND in GHL, only if they
// exist there and are still emailable. Nothing else is written.
const calls = []
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url)
  calls.push({ method: init.method || 'GET', path: u.pathname, body: init.body ? JSON.parse(init.body) : null })
  let body = {}
  if (u.pathname === '/contacts/search/duplicate') {
    const e = u.searchParams.get('email')
    body = e === 'gone@example.com' ? { contact: { id: 'g1' } }
      : e === 'already@example.com' ? { contact: { id: 'a1', dndSettings: { Email: { status: 'active' } } } }
      : { contact: null }
  } else {
    body = { contact: { id: 'g1' } }
  }
  return { ok: true, status: 200, json: async () => body, text: async () => '' }
}

const { pushUnsubscribesToGhl } = await import('../src/sync.js')
const clinic = { ghlToken: 'g', ghlLocationId: 'loc' }
const emails = new Set(['gone@example.com', 'already@example.com', 'notinghl@example.com'])

const out = await pushUnsubscribesToGhl(clinic, emails, { log: () => {} })
assert.equal(out.checked, 3)
assert.equal(out.updated, 1)
const puts = calls.filter((c) => c.method === 'PUT')
assert.equal(puts.length, 1)
assert.equal(puts[0].path, '/contacts/g1')
assert.equal(puts[0].body.dndSettings.Email.status, 'active')
assert.equal(puts[0].body.dndSettings.Email.message, 'Unsubscribed in Mailchimp')

// Dry run finds the same one and writes nothing.
calls.length = 0
const dry = await pushUnsubscribesToGhl(clinic, emails, { dryRun: true, log: () => {} })
assert.equal(dry.updated, 1)
assert.equal(calls.filter((c) => c.method === 'PUT').length, 0)

console.log('Unsubscribe tests passed.')
