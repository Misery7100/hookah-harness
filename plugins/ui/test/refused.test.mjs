// A gateway's 403 for too little money is not a wrong key.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const out = await build({ entryPoints: ['plugins/ui/.forks/dsh-client-ui-chat/src/client/conversation-nodes/event-projection.ts'], bundle: true, format: 'esm', write: false, platform: 'browser', nodePaths: [`${process.env.DSH_ROOT ?? ''}/node_modules`] })
const { displayFailure } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`)

test('a call refused for want of money says so with the sums alone; of any other refusal nothing is shown', () => {
  const said = message => displayFailure({ code: 'AUTH', message })
  assert.deepEqual(said('x API error (403): {"message":"Unable to reserve quota. Remaining balance: $0.210642; required amount: $0.420050 (request id: 1)"}'), { message: 'Not enough balance at this provider for this call: $0.210642 left, $0.420050 needed.' })
  assert.deepEqual(said('403 insufficient_user_quota for sk-secret'), { message: 'Not enough balance at this provider for this call.' })
  assert.deepEqual(said('401 Incorrect API key provided: sk-secret'), { code: 'AUTH', message: '' })
  assert.deepEqual(displayFailure({ code: 'SERVER', message: 'Busy' }), { code: 'SERVER', message: 'Busy' })
})
