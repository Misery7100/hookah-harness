// Spec 0017: the thinking of GPT models comes as bold headings with nothing between them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const out = await build({ entryPoints: ['plugins/ui/.forks/dsh-client-ui-chat/src/client/reasoning-text.ts'], bundle: true, format: 'esm', write: false })
const { reasoningText } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`)

test('each heading of the thinking stands in its own paragraph; anything else stays as it came', () => {
  assert.equal(reasoningText('**Counting cases****Checking sums****Choosing**'), '**Counting cases**\n\n**Checking sums**\n\n**Choosing**')
  for (const same of ['**Counting cases**\n\n**Checking sums**', 'Two **bold** words', '**Counting cases****', '****', '*****', '']) assert.equal(reasoningText(same), same)
})
