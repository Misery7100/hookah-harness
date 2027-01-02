/** One provider, several keys (0182): which key is for which models, and what each costs. The keys themselves are in dsh's key store alone. */
import { isClaude } from './efforts.js'

/** What the name of a key starts with where it stands as a seller inside its provider. */
const KEY = 'key:'
/** What the key of dsh's settings is called until the owner names it. */
export const FIRST = 'First key'
export const sellerOf = ({ id }) => `${KEY}${id}`
/** Whether a seller inside a provider is one of the owner's keys, and not somebody who sells in a market. */
export const isKey = (seller) => typeof seller === 'string' && seller.startsWith(KEY)

/** The keys kept for a provider by its address: those that were given for the one in dsh's settings now, so that no key goes to another. */
export const keysOf = (kept, { baseURL } = {}) => Object.hasOwn(kept ?? {}, baseURL) ? { ...kept[baseURL], more: kept[baseURL].more ?? [] } : { more: [] }

/** Which of a provider's models the first key is for: those it was given, or all, and those that no key was given. */
export const ofFirst = ({ first, more }, models) => models.filter((id) => first?.models === undefined || first.models.includes(id) || !more.some((one) => one.models.includes(id)))

/** The key a call outside a lane goes with: undefined for the first one, which goes before the others. */
export const usualKey = (keys, model) => ofFirst(keys, [model]).length > 0 ? undefined : keys.more.find(({ models }) => models.includes(model))

/** What a model costs with a key of this route, where the provider publishes both; undefined where it does not. */
export function routePrice(sells, route, model) {
  const factor = route !== undefined && Object.hasOwn(sells?.routes ?? {}, route) ? sells.routes[route].factor : undefined
  const list = Object.hasOwn(sells?.models ?? {}, model) ? sells.models[model] : undefined
  if (factor === undefined || !list?.on.includes(route)) return undefined
  const { on, ...prices } = list
  return { ...Object.fromEntries(Object.entries(prices).map(([what, dollars]) => [what, Number((dollars * factor).toPrecision(6))])), route }
}

/** The name a key's seller of a model goes by in lists of prices; of the first key it is the model's own. */
export const pricedAs = (model, seller) => seller === undefined ? model : `${model}@${seller}`

/** The prices that follow from the routes of a provider's keys: `{ [pricedAs]: { miss, hit, output, write?, route } }`. */
export const routePrices = (keys, models, sells) => Object.fromEntries([[undefined, keys.first?.route, ofFirst(keys, models)], ...keys.more.map((one) => [sellerOf(one), one.route, models.filter((id) => one.models.includes(id))])]
  .flatMap(([seller, route, ids]) => ids.flatMap((model) => { const price = routePrice(sells, route, model); return price ? [[pricedAs(model, seller), price]] : [] })))

/** Who sells the models of a provider with several keys: `{ [model]: [{ seller?, name, from }] }`, the first key without a `seller`; one whose secret this dsh does not have is `forbidden`. Undefined with one key, which is a single seller as ever. */
export function keySellers(keys, models, provider) {
  if (keys.more.length === 0) return undefined
  const first = new Set(ofFirst(keys, models))
  return Object.fromEntries(models.map((model) => [model, [
    ...first.has(model) ? [{ name: `${provider} · ${keys.first?.name ?? FIRST}`, from: provider }] : [],
    ...keys.more.filter((one) => one.models.includes(model)).map((one) => ({ seller: sellerOf(one), name: `${provider} · ${one.name}`, from: provider, ...one.missing && { missing: true, forbidden: true } })),
  ]]))
}

const amount = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0
/**
 * The routes a gateway of the "new-api" kind publishes, with what its models cost before the factor of a route:
 * `{ routes: { [route]: { factor, says? } }, models: { [model]: { miss, hit, output, write?, on } } }`, or undefined where it names no dollars.
 * ponytail: a model that costs more past some length of input counts with the lower price, as in the other lists.
 */
export function routesIn(answer) {
  const { group_ratio: factors, usable_group: words, price_unit: unit, currency, data } = answer ?? {}
  if (unit !== 'per_1m_tokens' || currency !== 'USD' || !Array.isArray(data) || typeof factors !== 'object' || factors === null) return undefined
  const routes = Object.fromEntries(Object.entries(factors).filter(([, factor]) => amount(factor)).map(([route, factor]) => [route, { factor, ...typeof words?.[route] === 'string' && words[route] !== '' && { says: words[route].slice(0, 300) } }]))
  const models = Object.fromEntries(data.flatMap((row) => {
    const { model_name: id, quota_type: kind, input_price: miss, completion_ratio: out, cache_ratio: cached, create_cache_ratio: written, enable_groups: on } = row ?? {}
    const sold = Array.isArray(on) ? on.filter((route) => Object.hasOwn(routes, route)) : []
    if (typeof id !== 'string' || kind !== 0 || !amount(miss) || !amount(out) || sold.length === 0) return []
    return [[id, { miss, hit: amount(cached) ? miss * cached : miss, output: miss * out, ...isClaude(id) && amount(written) && { write: miss * written }, on: sold }]]
  }))
  return Object.keys(models).length > 0 ? { routes, models } : undefined
}

/** What the owner says of a key, checked: `{ name, models, route? }`. Throws with what is wrong. */
export function checkKey({ name, models, route }, profile, sells) {
  const said = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : ''
  if (said === '' || said.length > 40) throw new Error('Give the key a name of at most 40 characters')
  const ids = profile.models.map(({ id }) => id).filter((id) => Array.isArray(models) && models.includes(id))
  if (ids.length === 0) throw new Error('Choose at least one model')
  if (route === undefined || route === '') return { name: said, models: ids }
  if (!Object.hasOwn(sells?.routes ?? {}, route)) throw new Error('The provider does not publish this route')
  const not = ids.find((id) => Object.hasOwn(sells.models, id) && !sells.models[id].on.includes(route))
  if (not !== undefined) throw new Error(`${not} is not on this route`)
  return { name: said, models: ids, route }
}
