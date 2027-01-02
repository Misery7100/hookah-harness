// A provider that is set up once asks each model in its own format (0180), held with dsh's own registry and adapter and a server that has both formats.
import { strict as assert } from 'node:assert'
import { execSync } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { askTyped, lookFor as lookForOne, openFormats, othersOf, placesOf, readPublished, recordOf, routeOf, saidNo as saidNoOf, withPart } from '../host/formats.js'
import { registerLanes } from '../host/lanes.js'

const AT = 'https://gw.example', gw = (ids, more) => ({ baseURL: `${AT}/v1`, api: 'openai-completions', models: ids.map((id) => ({ id })), ...more })
const claude = (ids, more) => gw(ids, { baseURL: AT, api: 'anthropic-messages', ...more })
const none = { own: [] }, OPUS = 'claude-opus-5-6', GEMINI = 'gemini-4-neon', GOOGLE = 'google-generative-ai'
const otherOf = (profile) => { const { id, ...at } = othersOf(profile)[0]; return at }
const lookFor = (profile, record, said, key, fetch, n = 0) => lookForOne(profile, record, said, othersOf(profile)[n], key, fetch), saidNo = (profile, record, said, n = 0) => saidNoOf(profile, record, said, othersOf(profile)[n])
const short = (places) => Object.fromEntries(places.map(({ id, api, baseURL, models }) => [id, `${api.split('-')[0]} ${baseURL} ${models.join()}`]))

test('each model is asked in the format of its family, and as the owner says before that (rows 1, 7)', () => {
  const found = { own: [], found: { api: 'anthropic-messages', baseURL: AT } }
  assert.deepEqual(short(placesOf(gw([OPUS, 'gpt-6']), none)), { '': `openai ${AT}/v1 ${OPUS},gpt-6` }, 'nothing known, nothing changed')
  assert.deepEqual(short(placesOf(gw([OPUS, 'gpt-6']), found)), { '': `openai ${AT}/v1 gpt-6`, other: `anthropic ${AT} ${OPUS}` })
  assert.deepEqual(short(placesOf(gw([OPUS, 'gpt-6']), { ...found, off: 'anthropic-messages' })), { '': `openai ${AT}/v1 ${OPUS},gpt-6` }, 'the owner removed it')
  // The other way round, out of what the provider publishes: a model it does not name stays where it is.
  const both = ['openai-completions', 'anthropic-messages']
  assert.deepEqual(short(placesOf(claude([OPUS, 'gpt-6', 'glm', 'odd'], { compat: { forceAdaptiveThinking: true } }), none, { [OPUS]: both, 'gpt-6': both, glm: ['anthropic-messages'] })), { '': `anthropic ${AT} ${OPUS},glm,odd`, other: `openai ${AT}/v1 gpt-6` })
  assert.deepEqual(short(placesOf(gw(['glm']), none, { glm: ['anthropic-messages'] })), { '': `openai ${AT}/v1 `, other: `anthropic ${AT} glm` }, 'it is served in no other')
  const own = { own: [{ id: 'a1', api: 'openai-completions', baseURL: 'https://two.example/v1', models: [OPUS, 'gone'] }], found: found.found }
  assert.deepEqual(short(placesOf(gw([OPUS, 'claude-haiku-5-5']), own)), { '': `openai ${AT}/v1 `, a1: `openai https://two.example/v1 ${OPUS}`, other: `anthropic ${AT} claude-haiku-5-5` })
  // The settings went over to the other format at the same address: what was found or removed then was the one they name now.
  assert.deepEqual(short(placesOf(claude([OPUS, 'gpt-6'], { compat: { forceAdaptiveThinking: true } }), found)), { '': `anthropic ${AT} ${OPUS},gpt-6` })
  for (const profile of [{ models: [] }, gw([OPUS], { api: GOOGLE }), gw([OPUS], { baseURL: undefined })]) assert.deepEqual(placesOf(profile, found), [])
  assert.deepEqual([otherOf(gw([])).baseURL, otherOf(claude([])).baseURL, otherOf(gw([], { baseURL: `${AT}/api/v1/` })).baseURL], [AT, `${AT}/v1`, `${AT}/api`])
})

test('Gemini goes out in its own format where the provider has it, beside the two others (0181 rows 1, 2, 3)', () => {
  const at = { api: GOOGLE, baseURL: `${AT}/v1beta` }, both = { own: [], found: { api: 'anthropic-messages', baseURL: AT }, gemini: { found: at } }, all = [OPUS, 'gpt-6', GEMINI]
  assert.deepEqual(short(placesOf(gw(all), both)), { '': `openai ${AT}/v1 gpt-6`, other: `anthropic ${AT} ${OPUS}`, gemini: `google ${AT}/v1beta ${GEMINI}` })
  assert.deepEqual(short(placesOf(claude(all, { compat: { forceAdaptiveThinking: true } }), { own: [], found: { api: 'openai-completions', baseURL: `${AT}/v1` }, gemini: { found: at } })), { '': `anthropic ${AT} ${OPUS}`, other: `openai ${AT}/v1 gpt-6`, gemini: `google ${AT}/v1beta ${GEMINI}` })
  assert.deepEqual(short(placesOf(gw(all), { ...both, gemini: undefined })), { '': `openai ${AT}/v1 gpt-6,${GEMINI}`, other: `anthropic ${AT} ${OPUS}` }, 'a store from before')
  assert.deepEqual(short(placesOf(gw(all), { ...both, gemini: { found: at, off: GOOGLE } })), { '': `openai ${AT}/v1 gpt-6,${GEMINI}`, other: `anthropic ${AT} ${OPUS}` }, 'the owner removed it')
  // What is published counts more than the name, both ways.
  const said = { [GEMINI]: ['openai-completions', 'anthropic-messages'], odd: [GOOGLE], two: [GOOGLE, 'openai-completions'] }
  assert.deepEqual(short(placesOf(gw([GEMINI, 'odd', 'two']), { ...none, gemini: { found: at } }, said)), { '': `openai ${AT}/v1 ${GEMINI},two`, gemini: `google ${AT}/v1beta odd` })
  // An address the owner typed is not judged by what is published for the usual one.
  assert.equal(short(placesOf(gw([GEMINI]), { ...none, gemini: { found: { api: GOOGLE, baseURL: 'https://two.example/v1beta' } } }, said)).gemini, `google https://two.example/v1beta ${GEMINI}`)
  assert.deepEqual(othersOf(gw([], { baseURL: `${AT}/v1beta` })).map(({ baseURL }) => baseURL), [`${AT}/v1beta`, `${AT}/v1beta`], "Claude's address stays as it was")
  // Each part of a record is its own.
  const record = { own: [], keeps: true, found: both.found, tried: 1, gemini: { found: at } }
  assert.deepEqual([withPart(record, 'gemini', { off: GOOGLE }), withPart(record, 'other', { off: 'x' })], [{ ...record, gemini: { off: GOOGLE } }, { own: [], keeps: true, gemini: { found: at }, off: 'x' }])
  assert.deepEqual(routeOf(gw([GEMINI], { compat: { thinkingFormat: 'deepseek' }, cacheRetention: 'long' }), { id: 'gemini', ...at, models: [GEMINI] }, true), { ...at, models: [{ id: GEMINI }] })
})

test('Gemini\'s format is asked for on its own, with its own address and key header (0181 rows 4, 6)', async () => {
  const asked = [], server = (serves) => async (url, { headers, body }) => { asked.push([url, headers['x-goog-api-key'] ?? headers.authorization ?? headers['x-api-key'], JSON.parse(body).contents?.[0].role]); return serves(url) ? new Response(url.includes('Generate') ? 'data: {"candidates":[]}\n\n' : 'data: {"choices":[]}\n\n') : new Response('{}', { status: 404 }) }
  const only = server((url) => url.includes('/v1beta/')), profile = gw([OPUS, 'gpt-6', GEMINI])
  assert.deepEqual(await lookFor(profile, none, undefined, 'k', only, 1), { found: { api: GOOGLE, baseURL: `${AT}/v1beta` } })
  assert.deepEqual(asked, [[`${AT}/v1beta/models/${GEMINI}:streamGenerateContent?alt=sse`, 'k', 'user']])
  assert.match((await lookFor(profile, none, undefined, 'k', server(() => false), 1)).tried.why, /gemini-4-neon is not served in Gemini's format/)
  assert.equal(await lookFor(gw(['gpt-6']), none, undefined, 'k', only, 1), undefined)
  // OpenAI's format gains nothing by a model that Gemini's has.
  assert.equal(await lookFor(claude([OPUS, GEMINI]), { own: [], gemini: { found: { api: GOOGLE, baseURL: `${AT}/v1beta` } } }, undefined, 'k', only), undefined)
  asked.length = 0
  await lookFor(gw([`models/${GEMINI}`]), none, undefined, 'k', only, 1)
  assert.equal(asked[0][0], `${AT}/v1beta/models/${GEMINI}:streamGenerateContent?alt=sse`, 'a name with its folder, as dsh asks it')
  assert.equal(saidNo(profile, none, { [GEMINI]: ['openai-completions'] }, 1), `By its own list ${GEMINI} is not served in Gemini's format`)
  // OpenAI's format is not judged by a Gemini model while another one can be asked.
  asked.length = 0
  await lookFor(claude([GEMINI, 'gpt-6']), none, undefined, 'k', async (url, { body }) => { asked.push(JSON.parse(body).model); return new Response('data: {"choices":[]}\n\n') })
  assert.deepEqual(asked, ['gpt-6'])
  for (const typed of ['https://two.example', 'https://two.example/v1beta/', 'https://two.example/v1']) assert.deepEqual(await askTyped(typed, { models: [GEMINI] }, only), { api: GOOGLE, baseURL: 'https://two.example/v1beta' })
  assert.deepEqual(await askTyped('https://two.example/v1', { models: [GEMINI] }, server((url) => url.includes('/v1/chat'))), { api: 'openai-completions', baseURL: 'https://two.example/v1' })
  assert.equal((await askTyped('https://two.example/v1', { models: [GEMINI, 'gpt-6'] }, server(() => true))).api, 'openai-completions', 'not for others')
})

test('what was said for one address does not count for another (the key goes nowhere else)', () => {
  const kept = { at: `${AT}/v1`, own: [{ id: 'a1', api: 'openai-completions', baseURL: 'https://two.example/v1', models: ['m'] }] }
  assert.deepEqual(recordOf(kept, gw(['m'])).own.map(({ id }) => id), ['a1'])
  for (const profile of [gw(['m'], { baseURL: 'https://other.example/v1' }), undefined]) assert.deepEqual(recordOf(kept, profile), { own: [] })
  assert.deepEqual(recordOf(undefined, undefined), { own: [] })
})

test('the level of thinking goes by the version of each Claude model (row 7)', () => {
  const OLD = 'claude-haiku-4-5', quiet = (profile) => placesOf(profile, none).find((one) => one.quiet)?.models
  assert.deepEqual([quiet(claude([OPUS, OLD, 'glm'])), quiet(claude([OPUS, OLD], { compat: { forceAdaptiveThinking: true } })), quiet(claude([OPUS], { compat: { forceAdaptiveThinking: false } })), quiet(gw([OPUS]))], [[OPUS], [OLD], undefined, undefined])
  assert.equal(quiet(claude([], { models: [{ id: OPUS, compat: { forceAdaptiveThinking: false } }] })), undefined, 'somebody\'s own word')
  const place = { id: 'other', api: 'anthropic-messages', baseURL: AT, models: [OPUS, OLD] }
  const profile = gw([], { displayName: 'GW', apiKeyEnv: 'K', headers: { 'x-a': '1' }, compat: { thinkingFormat: 'deepseek' }, cacheRetention: 'long', models: [{ id: OPUS, contextWindow: 9, compat: { supportsStore: false } }, { id: OLD }, { id: 'gpt-6' }] })
  assert.deepEqual(routeOf(profile, place, false), { displayName: 'GW', apiKeyEnv: 'K', headers: { 'x-a': '1' }, api: 'anthropic-messages', baseURL: AT, models: [{ id: OPUS, contextWindow: 9, compat: { forceAdaptiveThinking: true } }, { id: OLD, compat: { forceAdaptiveThinking: false } }] })
  assert.equal(routeOf(profile, place, true).cacheRetention, 'long')
  assert.deepEqual(routeOf(claude([OPUS], { compat: { supportsTemperature: false }, cacheRetention: 'long' }), { ...place, id: 'level' }), { api: 'anthropic-messages', baseURL: AT, compat: { supportsTemperature: false }, cacheRetention: 'long', models: [{ id: OPUS, compat: { forceAdaptiveThinking: true } }] })
  // No cache at all holds everywhere until the switch is on; what one OpenAI format understands, the other one refuses.
  assert.deepEqual([false, true].map((keeps) => routeOf({ ...profile, cacheRetention: 'none' }, place, keeps).cacheRetention), ['none', 'long'])
  assert.equal(routeOf(gw(['a'], { api: 'openai-responses', compat: { supportsMaxOutputTokens: false } }), { api: 'openai-completions', baseURL: AT, models: ['a'] }).compat, undefined)
  assert.equal(routeOf(claude(['gpt-6'], { cacheRetention: 'long' }), { api: 'openai-completions', baseURL: `${AT}/v1`, models: ['gpt-6'] }, true).cacheRetention, undefined, 'GPT has no such cache')
})

test('what a provider publishes is read without its key (row 6)', async () => {
  const asked = [], read = async (answer, baseURL = `${AT}/v1`) => (await readPublished(baseURL, async (url, options) => { asked.push([url, options.headers]); return answer() })).said
  const rows = [{ model_name: OPUS, supported_endpoint_types: ['openai', 'anthropic'] }, { model_name: 'gpt-6', supported_endpoint_types: ['openai-response', 'image'] }, { model_name: GEMINI, supported_endpoint_types: ['gemini'] }, { model_name: 7 }, null]
  assert.deepEqual(await read(() => Response.json({ data: rows })), { [OPUS]: ['openai-completions', 'anthropic-messages'], 'gpt-6': ['openai-responses'], [GEMINI]: [GOOGLE] })
  assert.deepEqual(asked, [[`${AT}/api/pricing`, undefined]])
  for (const answer of [() => Response.json({ data: [] }), () => Response.json({ data: [{ model_name: 'a' }] }), () => new Response('<html>'), () => new Response('', { status: 401 })]) assert.equal(await read(answer), null)
  for (const answer of [() => { throw new Error('no line') }, () => new Response('', { status: 503 }), () => new Response('', { status: 429 })]) await assert.rejects(read(answer), 'that says nothing, so what it said before counts')
  asked.length = 0
  assert.equal(await read(() => Response.json({ data: rows }), 'http://127.0.0.1:9/v1'), null)
  assert.equal(asked.length, 0)
})

test('otherwise one model is asked for one word in the other format', async () => {
  const asked = [], server = (serves) => async (url, { body }) => { const { model } = JSON.parse(body); asked.push([url, model]); return serves(url) ? new Response(url.includes('/messages') ? 'data: {"type":"message_start"}\n\n' : 'data: {"choices":[]}\n\n') : new Response('{}', { status: 404 }) }
  const look = (profile, serves, said, record = none) => lookFor(profile, record, said, 'k', server(serves))
  assert.deepEqual(await look(gw(['gpt-6', OPUS]), () => true), { found: { api: 'anthropic-messages', baseURL: AT } })
  assert.deepEqual(await look(claude([OPUS, 'gpt-6']), () => true), { found: { api: 'openai-completions', baseURL: `${AT}/v1` } })
  assert.deepEqual(asked, [[`${AT}/v1/messages`, OPUS], [`${AT}/v1/chat/completions`, 'gpt-6']])
  const { tried: { at, ...tried } } = await look(gw([OPUS]), () => false)
  assert.deepEqual([typeof at, tried], ['number', { why: `${OPUS} is not served in Claude's format`, models: [OPUS] }])
  assert.deepEqual(await look(gw(['gpt-6']), () => true), undefined, 'no model would gain, which says nothing of a later one')
  // What it publishes of these models is enough; of others it says nothing.
  asked.length = 0
  assert.deepEqual([await look(gw([OPUS]), () => true, { [OPUS]: ['anthropic-messages'] }), await look(gw([OPUS]), () => true, { [OPUS]: ['openai-completions'] })], [{}, {}])
  assert.deepEqual([{ [OPUS]: ['openai-completions'] }, { [OPUS]: ['anthropic-messages'] }, undefined].map((said) => saidNo(gw([OPUS]), none, said)), [`By its own list ${OPUS} is not served in Claude's format`, undefined, undefined])
  assert.equal(asked.length, 0)
  assert.ok((await look(gw([OPUS]), () => true, { 'claude-other': ['anthropic-messages'] })).found)
  // Where the owner gave the format another address, that one is asked.
  const two = { api: 'anthropic-messages', baseURL: 'https://two.example' }
  assert.deepEqual(await look(gw([OPUS]), (url) => url.startsWith('https://two'), undefined, { own: [], found: two }), { found: two })
  await assert.rejects(look(gw([OPUS]), () => false, { [OPUS]: ['anthropic-messages'] }, { own: [], found: two }), /two\.example/, 'and it stays theirs')
  for (const answer of [async () => new Response('{}', { status: 529 }), async () => { throw new Error('no line') }]) await assert.rejects(lookFor(gw([OPUS]), none, undefined, 'k', answer), /busy|did not answer/)
  // An address the owner typed: the format of the model's family first, with and without /v1.
  asked.length = 0
  assert.deepEqual(await askTyped('https://two.example/v1/', { models: [OPUS] }, server((url) => url.includes('/messages'))), { api: 'anthropic-messages', baseURL: 'https://two.example' })
  assert.deepEqual(await askTyped('https://two.example', { models: ['gpt-6'] }, server((url) => url.includes('/v1/chat'))), { api: 'openai-completions', baseURL: 'https://two.example/v1' })
  assert.equal(asked.length, 5, 'Responses too, with and without /v1')
  const responses = async (url) => url.endsWith('/v1/responses') ? new Response('data: {"type":"response.created"}\n\n') : new Response('{}', { status: 404 })
  assert.deepEqual(await askTyped('https://two.example', { api: 'openai-responses', models: ['gpt-6'] }, responses), { api: 'openai-responses', baseURL: 'https://two.example/v1' })
  await assert.rejects(askTyped('https://two.example', { models: [OPUS] }, async (url) => url.includes('/messages') ? new Response('{}', { status: 529 }) : new Response('data: {"choices":[]}\n\n')), /busy/, 'not taken for the other format')
  // GPT shows its thinking in Responses alone, so that is asked first, but not where another model is to go there too.
  const all = async () => new Response('data: {"type":"response.created","choices":[]}\n\n')
  assert.deepEqual([(await askTyped('https://two.example/v1', { models: ['openai/gpt-6'] }, all)).api, (await askTyped('https://two.example/v1', { models: ['gpt-6', 'glm'] }, all)).api], ['openai-responses', 'openai-completions'])
  await assert.rejects(askTyped('https://two.example', { models: [OPUS] }, server(() => false)), /no model with this name, asked for claude/)
})

// ---- with dsh's own code ----

const dshRoot = process.env.DSH_ROOT ?? join(execSync('npm root -g', { encoding: 'utf8' }).trim(), '@deepseek-ai/dsh')
const { resolve } = createRequire(join(dshRoot, 'package.json'))
const load = (name) => import(pathToFileURL(join(dshRoot, 'node_modules/@deepseek-ai', name, 'lib/index.js')))
const { Context } = await load('cordis'), llm = await load('dsh-llm'), piAi = await load('dsh-llm-pi-ai')

const event = (data) => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`, chunk = (data) => `data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: 'm', ...data })}\n\n`
const inClaude = [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'm', content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 1, cache_read_input_tokens: 4 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'thought' } }, { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'signed' } }, { type: 'content_block_stop', index: 0 },
  { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'said' } }, { type: 'content_block_stop', index: 1 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }].map(event).join('')
const inOpenAI = [{ choices: [{ index: 0, delta: { role: 'assistant', content: 'said' }, finish_reason: null }] }, { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }, { choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }].map(chunk).join('') + 'data: [DONE]\n\n'

const said = { id: 'm1', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'said', annotations: [] }] }, thought = { id: 'r1', type: 'reasoning', summary: [{ type: 'summary_text', text: 'thought' }], encrypted_content: 'sealed' }
const inResponses = [{ type: 'response.created', response: { id: 'resp' } }, { type: 'response.output_item.added', output_index: 0, item: { ...thought, summary: [] } }, { type: 'response.reasoning_summary_part.added', item_id: 'r1', output_index: 0, summary_index: 0, part: { type: 'summary_text', text: '' } }, { type: 'response.reasoning_summary_text.delta', item_id: 'r1', output_index: 0, summary_index: 0, delta: 'thought' }, { type: 'response.output_item.done', output_index: 0, item: thought },
  { type: 'response.output_item.added', output_index: 1, item: { ...said, content: [] } }, { type: 'response.content_part.added', item_id: 'm1', output_index: 1, content_index: 0, part: { type: 'output_text', text: '', annotations: [] } }, { type: 'response.output_text.delta', item_id: 'm1', output_index: 1, content_index: 0, delta: 'said' }, { type: 'response.output_item.done', output_index: 1, item: said },
  { type: 'response.completed', response: { id: 'resp', status: 'completed', output: [thought, said], usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15, input_tokens_details: { cached_tokens: 0 } } } }].map(event).join('')

const inGemini = [{ candidates: [{ content: { role: 'model', parts: [{ text: 'thought', thought: true }] } }] }, { candidates: [{ content: { role: 'model', parts: [{ text: 'said', thoughtSignature: 'c2VhbGVk' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, cachedContentTokenCount: 4, candidatesTokenCount: 2, thoughtsTokenCount: 3, totalTokenCount: 15 } }].map((data) => `data: ${JSON.stringify(data)}\n\n`).join('')

const seen = [], steps = []
let status = 200, onClaude, ctx, formats, records, lanes, listed, keys, chosen
const server = createServer(async (req, res) => {
  let body = ''
  for await (const part of req) body += part
  const claude = req.url.includes('/messages')
  seen.push({ claude, url: req.url, headers: req.headers, body: JSON.parse(body) })
  if (claude) await onClaude?.()
  if (claude && status !== 200) return res.writeHead(status, { 'content-type': 'application/json' }).end('{"error":{"message":"not here"}}')
  res.writeHead(200, { 'content-type': 'text/event-stream' }).end(req.url.includes('GenerateContent') ? inGemini : claude ? inClaude : req.url.endsWith('/responses') ? inResponses : inOpenAI)
})
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  process.env.FORMATS_TEST_KEY = 'made-up'
  const baseURL = `http://127.0.0.1:${server.address().port}/v1`, models = [OPUS, 'gpt-6', GEMINI].map((id) => ({ id, name: id, contextWindow: 100_000, maxTokens: 9000, reasoningEfforts: { low: 'low', high: 'high' } }))
  const profile = { displayName: 'Gateway', api: 'openai-completions', baseURL, apiKeyEnv: 'FORMATS_TEST_KEY', models }
  records = { own: [], found: otherOf(profile) }
  ctx = new Context()
  await ctx.plugin(llm.default)
  await ctx.plugin(piAi, { providers: { gw: profile } })
  formats = openFormats({ read: () => [['gw', profile, records, undefined, keys]], warn: (what, error) => { throw error } })
  await ctx.plugin({ name: 'formats', inject: ['llm', 'piAiProviders'], apply: (child) => { listed = child; formats.open(child) } })
  lanes = registerLanes(ctx, { formats, models: () => [{ id: 'opus', name: 'Opus', sellers: [{ key: 'k', provider: 'gw', model: OPUS, seller: 'marin' }] }], pick: ({ tried }) => chosen ? chosen : tried?.size ? { key: 'k2', provider: 'gw', model: 'gpt-6' } : { key: 'k', provider: 'gw', model: OPUS, seller: 'marin' }, failed: ({ tried, seller }) => { tried.add(seller.key); return true }, record: (step, { provider, model }, seller, key) => steps.push({ provider, model, seller: seller?.seller ?? key, cached: step.cached, wait: step.wait }) })
  lanes.show(true)
})
after(() => { server.close() })
beforeEach(() => { seen.length = 0; steps.length = 0; status = 200; onClaude = undefined; formats?.again('gw', 'other') })

const user = (text) => llm.createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
/** As dsh's agent makes a call: what was prepared for the provider of the session, which the answer is then stored under. */
async function call(provider, model, messages) {
  const prepared = await ctx.llm.prepareCall({ provider, model, reasoningEffort: 'high' }), assembler = new llm.BlockAssembler()
  let finish
  for await (const part of prepared.stream(Object.freeze({ ...prepared.config, messages, sessionId: 's' }))) { assembler.push(part); if (part.type === 'finish') finish = part.reason }
  return { finish, message: { id: `a${messages.length}`, role: 'assistant', content: assembler.blocks(), source: { kind: 'model', provider, model, ...assembler.replayState && { replayState: assembler.replayState } } } }
}

test('Claude goes out in Claude\'s format and its thinking comes back with the next call; GPT goes as it did; both count as the provider\'s (rows 2, 3)', async () => {
  const first = await call('gw', OPUS, [user('one')])
  assert.deepEqual(first.message.content.map(({ type, text }) => [type, text]), [['reasoning', 'thought'], ['text', 'said']])
  await call('gw', OPUS, [user('one'), first.message, user('two')])
  await call('gw', 'gpt-6', [user('one'), first.message, user('two')])
  assert.deepEqual(seen.map(({ claude, body, headers }) => [claude, body.model, body.thinking?.type, (headers['x-api-key'] ?? headers.authorization).endsWith('made-up')]), [[true, OPUS, 'adaptive', true], [true, OPUS, 'adaptive', true], [false, 'gpt-6', undefined, true]])
  assert.equal(seen[1].body.messages[1].content.find(({ type }) => type === 'thinking')?.signature, 'signed')
  assert.ok(!JSON.stringify(seen[2].body).includes('signed'))
  assert.deepEqual(steps.map(({ wait, ...one }) => one), [OPUS, OPUS, 'gpt-6'].map((model) => ({ provider: 'gw', model, seller: undefined, cached: model === OPUS ? 4 : 0 })))
})

test('through a lane too, with the rule for the seller inside the market (row 3)', async () => {
  const first = await call('hookah-usual', 'opus', [user('one')])
  await call('hookah-usual', 'opus', [user('one'), first.message, user('two')])
  assert.deepEqual(seen.map(({ claude, headers }) => [claude, headers['x-architect-rules']?.includes('marin')]), [[true, true], [true, true]])
  assert.equal(seen[1].body.messages[1].content.find(({ type }) => type === 'thinking')?.signature, 'signed')
  assert.deepEqual(steps.map(({ provider, seller }) => [provider, seller]), [['gw', 'marin'], ['gw', 'marin']])
})

test('no list of dsh has the routes (row 2)', () => {
  const ids = () => [ctx.llm.listProviders().map(({ id }) => id), ctx.llm.listConfigurableProviders().filter(({ provider }) => /gw|format/.test(provider)).map(({ provider }) => provider)]
  assert.deepEqual(ids(), [['gw', 'hookah-usual', 'hookah-fast', 'hookah-cheap', 'hookah-seller'], ['gw']])
  assert.equal(formats.home('hookah-format:gw:other'), 'gw')
})

test('a format that is not served sends the same call as the settings say, and the next ones at once; a busy server does not (row 4)', async () => {
  status = 404
  const { finish, message } = await call('gw', OPUS, [user('one')])
  assert.deepEqual([finish.kind, message.content.at(-1).text, seen.map(({ claude }) => claude)], ['stop', 'said', [true, false]])
  assert.match(formats.downAt('gw', 'other').why, /not here/)
  status = 200
  await call('gw', OPUS, [user('one')])
  assert.deepEqual(seen.map(({ claude }) => claude), [true, false, false])
  formats.again('gw', 'other')
  status = 529
  assert.equal((await call('gw', OPUS, [user('one')])).finish.kind, 'error')
  assert.deepEqual([seen.at(-1).claude, formats.downAt('gw', 'other')], [true, undefined])
})

test('a call that learns an address is gone says nothing of the address that took its place meanwhile; its time is not the next one\'s', async () => {
  const { found } = records
  status = 404
  // While the first call waits, the owner gives the format another address.
  onClaude = async () => { await new Promise((done) => setTimeout(done, 120)); records.found = { ...found, baseURL: `${found.baseURL}/` }; formats.sync() }
  await call('gw', OPUS, [user('one')])
  assert.deepEqual([seen.map(({ claude }) => claude), formats.downAt('gw', 'other')], [[true, false], undefined])
  assert.equal(steps.length, 1)
  assert.ok(steps[0].wait < 100, 'the wait for the one that was not there does not count')
  records.found = found
  formats.sync()
})

test('a small job of a lane goes to another seller when the first one fails at once', async () => {
  status = 529
  const prepared = await ctx.llm.prepareCall({ provider: 'hookah-usual', model: 'opus' }), assembler = new llm.BlockAssembler()
  for await (const part of prepared.stream(Object.freeze({ ...prepared.config, messages: [user('one')], purpose: 'title' }))) assembler.push(part)
  assert.deepEqual([assembler.blocks().at(-1).text, seen.map(({ claude }) => claude)], ['said', [true, false]])
})

test('GPT at an address of its own in Responses: its thinking shows, and goes back with the next call', async () => {
  records.own = [{ id: 'a1', api: 'openai-responses', baseURL: records.found.baseURL + '/v1', models: ['gpt-6'] }]
  formats.sync()
  const first = await call('gw', 'gpt-6', [user('one')])
  assert.deepEqual(first.message.content.map(({ type, text }) => [type, text]), [['reasoning', 'thought'], ['text', 'said']])
  await call('gw', 'gpt-6', [user('one'), first.message, user('two')])
  assert.deepEqual(seen.map(({ url, body }) => [url, body.reasoning?.effort, body.reasoning?.summary]), Array(2).fill(['/v1/responses', 'high', 'auto']))
  assert.ok(JSON.stringify(seen[1].body.input).includes('sealed'))
  records.own = []
  formats.sync()
})

test('Gemini in its own format: its thinking shows and goes back signed, its level and cached tokens count (0181)', async () => {
  records.gemini = { found: { api: GOOGLE, baseURL: `${records.found.baseURL}/v1beta` } }
  formats.sync()
  const first = await call('gw', GEMINI, [user('one')])
  assert.deepEqual(first.message.content.map(({ type, text }) => [type, text]), [['reasoning', 'thought'], ['text', 'said']])
  await call('gw', GEMINI, [user('one'), first.message, user('two')])
  assert.deepEqual(seen.map(({ url, headers, body }) => [url, headers['x-goog-api-key'], body.generationConfig.thinkingConfig]), Array(2).fill([`/v1beta/models/${GEMINI}:streamGenerateContent?alt=sse`, 'made-up', { includeThoughts: true, thinkingLevel: 'HIGH' }]))
  assert.ok(JSON.stringify(seen[1].body.contents).includes('c2VhbGVk'))
  assert.deepEqual(steps.map(({ provider, cached }) => [provider, cached]), [['gw', 4], ['gw', 4]])
  delete records.gemini
  formats.sync()
})

test('a further key goes out with the calls for it alone, in the format of each model, and no failure moves one to another key (0182 rows 2, 3, 4)', async () => {
  process.env.FORMATS_TEST_SECOND = 'second', process.env.FORMATS_TEST_THIRD = 'third'
  const sentWith = () => seen.map(({ claude, headers, body }) => [claude, (headers['x-api-key'] ?? headers.authorization).split(' ').at(-1), body.model])
  records = { own: [], found: otherOf({ api: 'openai-completions', baseURL: `http://127.0.0.1:${server.address().port}/v1` }) }
  keys = { first: { models: ['gpt-6'] }, more: [{ id: 'aa', name: 'Two', ref: 'FORMATS_TEST_SECOND', models: [OPUS] }, { id: 'bb', name: 'Three', ref: 'FORMATS_TEST_THIRD', models: [OPUS, 'gpt-6'] }] }
  formats.sync()
  const first = await call('gw', OPUS, [user('one')])
  await call('gw', OPUS, [user('one'), first.message, user('two')])
  await call('gw', 'gpt-6', [user('one')])
  assert.deepEqual(sentWith(), [[true, 'second', OPUS], [true, 'second', OPUS], [false, 'made-up', 'gpt-6']], 'outside a lane')
  assert.equal(seen[1].body.messages[1].content.find(({ type }) => type === 'thinking')?.signature, 'signed')
  seen.length = 0
  for (const model of [OPUS, 'gpt-6']) { chosen = { key: 'k', provider: 'gw', model, seller: 'key:bb' }; await call('hookah-usual', 'opus', [user('one')]) }
  assert.deepEqual(sentWith(), [[true, 'third', OPUS], [false, 'third', 'gpt-6']], 'through a lane')
  assert.ok(seen.every(({ headers }) => headers['x-architect-rules'] === undefined), 'a key is no seller of a market')
  assert.deepEqual(steps.map(({ seller }) => seller), ['key:aa', 'key:aa', undefined, 'key:bb', 'key:bb'])
  // An address that does not serve the format, and a key that is gone.
  seen.length = 0
  status = 404
  chosen = { key: 'k', provider: 'gw', model: OPUS, seller: 'key:bb' }
  await call('hookah-usual', 'opus', [user('one')])
  await call('hookah-usual', 'opus', [user('one')])
  assert.deepEqual(sentWith(), [[true, 'third', OPUS], [false, 'third', OPUS], [false, 'third', OPUS]], 'as the settings say, and still with its own key')
  seen.length = 0
  keys = undefined
  formats.sync()
  await assert.rejects(async () => { const { finish } = await call('hookah-usual', 'opus', [user('one')]); throw new Error(finish.failure.message) }, /This key was removed/)
  assert.equal(seen.length, 0)
  chosen = undefined
})

test('a format that is removed is gone with the next call', async () => {
  const { found } = records
  delete records.found
  formats.sync()
  await call('gw', OPUS, [user('one')])
  records.found = found
  formats.sync()
  await call('gw', OPUS, [user('one')])
  assert.deepEqual(seen.map(({ claude }) => claude), [false, true])
  // The plugin goes: dsh's lists are its own again, and a call goes as the settings say.
  await listed.fiber.dispose()
  assert.ok(!ctx.llm.listProviders().some(({ id }) => formats.isRoute(id)))
  await call('gw', OPUS, [user('one')])
  assert.equal(seen.at(-1).claude, false)
})
