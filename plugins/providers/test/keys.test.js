import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openFormats } from '../host/formats.js'
import { checkKey, isKey, keySellers, keysOf, ofFirst, routePrices, routesIn, usualKey } from '../host/keys.js'
import { openChoice } from '../host/choice.js'
import { keyOf, modelsOf, paidOf } from '../host/models.js'
import { keyPrice } from '../host/prices.js'

const OPUS = 'claude-opus-5-6', GPT = 'gpt-6', AT = 'https://gw.example/v1'
const profile = { baseURL: AT, api: 'openai-completions', apiKeyEnv: 'FIRST', models: [OPUS, GPT].map((id) => ({ id, name: id })) }
const published = {
  price_unit: 'per_1m_tokens', currency: 'USD', group_ratio: { cheap: 0.25, fine: 0.5, gpt: 0.1 }, usable_group: { cheap: 'May wait' },
  data: [
    { model_name: OPUS, quota_type: 0, input_price: 4, completion_ratio: 5, cache_ratio: 0.1, create_cache_ratio: 1.25, enable_groups: ['cheap', 'fine', 'unknown'] },
    { model_name: GPT, quota_type: 0, input_price: 2, completion_ratio: 4, cache_ratio: 0.1, create_cache_ratio: 1.25, enable_groups: ['gpt'] },
    { model_name: 'picture-1', quota_type: 1, model_price: 1, enable_groups: ['gpt'] },
  ],
}
const two = { first: { name: 'GPT', route: 'gpt', models: [GPT] }, more: [{ id: 'aa', name: 'Cheap', ref: 'A', route: 'cheap', models: [OPUS] }, { id: 'bb', name: 'Fine', ref: 'B', route: 'fine', models: [OPUS] }] }

test('keys: they count for the address they were given for alone', () => {
  assert.equal(keysOf({ [AT]: two }, profile).more.length, 2)
  assert.deepEqual(keysOf({ [AT]: two }, { ...profile, baseURL: 'https://other.example/v1' }), { more: [] })
  assert.deepEqual(keysOf(undefined, {}), { more: [] })
})

test('keys: a call outside a lane has the first key that is for its model, and a model nobody was given has the first', () => {
  assert.equal(usualKey(two, GPT), undefined)
  assert.equal(usualKey(two, OPUS).id, 'aa')
  assert.equal(usualKey(two, 'new-model'), undefined)
  assert.deepEqual(ofFirst(two, [OPUS, GPT, 'new-model']), [GPT, 'new-model'])
  assert.deepEqual(ofFirst({ more: two.more }, [OPUS]), [OPUS], 'a first key nobody limited is for all')
})

test('keys: routes and prices come from what the provider publishes in dollars', () => {
  const sells = routesIn(published)
  assert.deepEqual(sells.routes.cheap, { factor: 0.25, says: 'May wait' })
  assert.deepEqual(Object.keys(sells.models), [OPUS, GPT])
  assert.deepEqual(routePrices(two, [OPUS, GPT], sells), {
    [GPT]: { miss: 0.2, hit: 0.02, output: 0.8, route: 'gpt' },
    [`${OPUS}@key:aa`]: { miss: 1, hit: 0.1, output: 5, write: 1.25, route: 'cheap' },
    [`${OPUS}@key:bb`]: { miss: 2, hit: 0.2, output: 10, write: 2.5, route: 'fine' },
  })
  assert.deepEqual(routesIn({ ...published, data: [null, ...published.data] }), sells, 'a row that is none is passed over')
  for (const not of [undefined, {}, { ...published, currency: 'CNY' }, { ...published, price_unit: undefined }, { ...published, group_ratio: null }]) assert.equal(routesIn(not), undefined)
  // A route that is published no more gives no price.
  assert.deepEqual(routePrices(two, [OPUS], { ...sells, routes: {} }), {})
})

test('keys: each is a seller of its own, with its own price; the first has the name it had', () => {
  const sells = routesIn(published), groups = [{ id: 'gw', name: 'gw', models: profile.models }]
  const sellers = (keys, own = []) => Object.fromEntries(modelsOf({ groups, lists: { prices: {}, routes: { gw: routePrices(keys, [OPUS, GPT], sells) } }, keys: { gw: keySellers(keys, [OPUS, GPT], 'Gateway') }, kept: { own } }).map(({ sellers }) => [sellers[0].model, sellers.map(({ seller, name, price }) => [seller, name, price?.miss, price?.source.kind])]))
  assert.deepEqual(sellers(two), { [OPUS]: [['key:aa', 'Gateway · Cheap', 1, 'route'], ['key:bb', 'Gateway · Fine', 2, 'route']], [GPT]: [[undefined, 'Gateway · GPT', 0.2, 'route']] })
  assert.deepEqual(sellers({ more: [] }), { [OPUS]: [[undefined, 'gw', undefined, undefined]], [GPT]: [[undefined, 'gw', undefined, undefined]] })
  // What the owner typed for one key is not the price of the others.
  const own = [{ provider: 'gw', model: `${OPUS}@key:bb`, miss: 9, hit: 9, output: 9, hours: '', peakFactor: 1 }]
  assert.deepEqual(sellers(two, own)[OPUS].map(([, , miss]) => miss), [1, 9])
  // Without a route a key costs what the provider costs, and hours typed for it alone count.
  const plain = { more: [{ id: 'aa', name: 'Two', models: [OPUS] }] }, lists = { prices: {}, routes: {} }, usual = { provider: 'gw', model: OPUS, miss: 3, hit: 1, output: 5, hours: '', peakFactor: 1 }
  assert.equal(keyPrice(lists, [usual], 'gw', OPUS, 'key:aa').miss, 3)
  const routed = { ...lists, routes: { gw: routePrices(two, [OPUS], sells) } }, hours = { provider: 'gw', model: `${OPUS}@key:aa`, hours: 'Mon-Fri 01:00-04:00', peakFactor: 2 }
  assert.deepEqual([keyPrice(routed, [hours, usual], 'gw', OPUS, 'key:aa')].map(({ miss, hours, peakFactor }) => [miss, hours, peakFactor]), [[1, 'Mon-Fri 01:00-04:00', 2]])
  assert.ok(keySellers({ more: [{ ...plain.more[0], missing: true }] }, [OPUS], 'G')[OPUS][1].forbidden, 'a key this dsh does not have')
})

test('keys: what the owner says of one is checked', () => {
  const sells = routesIn(published), check = (said) => () => checkKey({ name: 'x', models: [OPUS], ...said }, profile, sells)
  assert.deepEqual(check({ name: '  My   key ', route: 'fine', models: [OPUS, 'not-mine'] })(), { name: 'My key', models: [OPUS], route: 'fine' })
  assert.deepEqual(check({ route: '' })(), { name: 'x', models: [OPUS] })
  assert.throws(check({ name: ' ' }), /a name/)
  assert.throws(check({ models: ['not-mine'] }), /at least one model/)
  assert.throws(check({ route: 'made-up' }), /does not publish/)
  assert.throws(check({ models: [OPUS, GPT], route: 'fine' }), /gpt-6 is not on this route/)
})

test('keys: every key has routes of its own, and none goes where another does', () => {
  const held = new Map(), ctx = { llm: { listProviders: () => [], listConfigurableProviders: () => [] }, effect: (begin) => begin(), piAiProviders: { register: (id, route) => { held.set(id, route); return Object.assign(() => held.delete(id), { replace: (next) => held.set(id, next) }) } } }
  let keys = two
  const formats = openFormats({ warn: (_, error) => { throw error }, read: () => [['gw', profile, { own: [], found: { api: 'anthropic-messages', baseURL: 'https://gw.example' } }, undefined, keys]] })
  formats.open(ctx)
  const shape = () => Object.fromEntries([...held].map(([id, { apiKeyEnv, api, models }]) => [id, [apiKeyEnv, api, models.map(({ id }) => id).join()]]))
  assert.deepEqual(shape(), { 'hookah-format:gw:other': ['FIRST', 'anthropic-messages', OPUS], 'hookah-format:gw:@aa': ['A', 'openai-completions', OPUS], 'hookah-format:gw:other@aa': ['A', 'anthropic-messages', OPUS], 'hookah-format:gw:@bb': ['B', 'openai-completions', OPUS], 'hookah-format:gw:other@bb': ['B', 'anthropic-messages', OPUS] })
  for (const id of held.keys()) assert.equal(formats.home(id), 'gw')
  assert.equal(formats.at('gw', OPUS, 'key:bb').seller, 'key:bb')
  assert.equal(formats.at('gw', OPUS).seller, 'key:aa', 'the usual one')
  assert.equal(formats.at('gw', GPT), undefined, 'as dsh is set up, with the first key')
  assert.equal(formats.at('gw', GPT, 'key:bb'), undefined, 'not for this model')
  // A format that is not served rests, and the key goes on in the one of the settings.
  formats.fails(formats.at('gw', OPUS, 'key:bb'), 'gone')
  assert.deepEqual([formats.at('gw', OPUS, 'key:bb').id, formats.at('gw', OPUS, 'key:aa').id], ['hookah-format:gw:@bb', 'hookah-format:gw:other@aa'])
  assert.equal(formats.downAt('gw', 'other').why, 'gone')
  assert.deepEqual([formats.keyOf('gw', OPUS), formats.keyOf('gw', GPT)], ['key:aa', undefined])
  // One in the format of dsh's settings needs a route too: the settings have the first key.
  keys = { ...two, more: [{ ...two.more[0], models: [GPT] }] }
  formats.sync()
  assert.deepEqual(shape()['hookah-format:gw:@aa'], ['A', 'openai-completions', GPT])
  assert.equal(held.has('hookah-format:gw:other@bb'), false)
  assert.equal(formats.at('gw', OPUS).seller, undefined, 'nobody else has it, so the first')
  assert.ok(isKey('key:aa') && !isKey('marin') && !isKey(undefined))
})

test('keys: one that is refused rests alone, and the next of the same provider goes on', () => {
  const kinds = { chats: { cost: 1, step: 1000 } }, seller = (inside, cost) => ({ key: keyOf({ provider: 'gw', model: OPUS, seller: inside }), provider: 'gw', model: OPUS, seller: inside, name: inside ?? 'First', used: true, kinds: { chats: { ...kinds.chats, cost } } })
  const model = { id: 'opus', name: 'Opus', maker: { chats: 20 }, sellers: [seller('key:aa', 1), seller('key:bb', 2), seller(undefined, 3)] }
  const choice = openChoice({ limits: () => ({ fast: 30, cheap: 4, sessions: 2, keeps: false, night: { on: false }, work: { chats: 'cheap', small: 'cheap' } }), kindOf: () => 'chats' })
  const pick = () => choice.pick({ lane: 'hookah-cheap', model, sessionId: 's', purpose: 'assistant' }).seller
  const refused = () => choice.next({ lane: 'hookah-cheap', model, sessionId: 's', failure: { code: 'AUTH', message: 'no' } })
  assert.equal(pick(), 'key:aa')
  assert.equal(refused().to, 'key:bb')
  assert.equal(pick(), 'key:bb')
  assert.equal(refused().to, 'First')
})

test('keys: calls of a key that is gone are counted at the price of the provider', () => {
  const step = { at: Date.now() - 1000, provider: 'gw', model: OPUS, seller: 'key:gone', fresh: 1e6, cached: 0, out: 0 }
  assert.deepEqual(paidOf([step], [], [{ provider: 'gw', model: OPUS, miss: 2, hit: 1, output: 1, hours: '', peakFactor: 1 }]), { gw: 2 })
})
