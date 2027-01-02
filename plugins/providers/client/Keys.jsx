// What stands under a provider of its keys: one line each, and a key as a seller of its own (0182, board 1A).
import { useState } from 'react'
import { IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { About, Button, Dialog, Failed, Field, Row, Select } from '../../../kit/kit.jsx'
import { Act, Footer, Labelled, useSend } from './form.jsx'
import { whoText } from './Formats.jsx'
import { More } from './More.jsx'
import { useRun } from './run.js'
import { dollars } from './say.js'
import { question } from './source.js'

const HOW = 'Each key has the models it is for, and stands on their pages as a seller of its own, with its own price, speed and switch. Lanes choose among them and go on with another when one fails. Outside a lane the first key that is for a model is taken. What is left is read with the first key. Without Hookah dsh knows that one alone.'
const NONE = '', capital = text => text.charAt(0).toUpperCase() + text.slice(1)
const ofList = factor => factor === 1 ? 'the list price' : factor === .5 ? 'half of the list price' : factor > 1 ? `${Number(factor.toFixed(2))} times the list price` : `${Number((100 * factor).toPrecision(3))}% of the list price`
/** What a key's route is and costs, in words. */
export const routeText = (keys, route) => { const known = keys.routes.find(({ id }) => id === route); return `${capital(route)} route, ${known ? ofList(known.factor) : 'which is not published any more'}` }
/** A name for a key that is called by its route, other than those there are. */
export const freeName = (route, names) => { const taken = new Set(names.map(name => name.toLowerCase())), short = capital(route).slice(0, 36); let name = short; for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${short} ${n}`; return name }

/** A key that is added, or what one is for; `one` is the key that is changed. */
function KeyForm({ provider, one, source, onClose }) {
  // As they were when this was opened: saving changes them behind it.
  const [{ keys, models }] = useState(provider), first = one?.id === ''
  const [secret, setSecret] = useState(''), [name, setName] = useState(one?.name ?? ''), [route, setRoute] = useState(one?.route ?? NONE), [on, setOn] = useState(() => new Set(one?.models)), [state, send] = useSend(source)
  const chosen = keys.routes.find(({ id }) => id === route), open = id => chosen === undefined || chosen.models.includes(id) || keys.unsold.includes(id)
  const others = keys.list.filter(({ id }) => id !== one?.id).map(({ name }) => name)
  const turn = id => setOn(before => { const now = new Set(before); if (!now.delete(id)) now.add(id); return now })
  // A key that is called by its route gets the name of the new one.
  const choose = id => { if (one !== undefined && id !== NONE && route !== NONE && freeName(route, others) === name) setName(freeName(id, others)); setRoute(id); const its = keys.routes.find(one => one.id === id)?.models; if (its) setOn(before => { const kept = [...its, ...keys.unsold].filter(model => before.has(model)); return new Set(kept.length > 0 ? kept : its) }) }
  // A new key with a route is called by it.
  const named = one === undefined && chosen !== undefined, called = named ? freeName(route, others) : name.trim()
  const wanted = models.map(({ id }) => id).filter(id => open(id) && on.has(id)), ready = (one !== undefined || secret.trim() !== '') && called !== '' && wanted.length > 0
  const save = async event => { event?.preventDefault(); if (ready && state.busy === undefined && await send('key', { provider: provider.id, id: one?.id, name: called, models: wanted, ...chosen && { route }, ...one === undefined && { secret } })) onClose({ name: called, route: chosen && route }) }
  return <Dialog title={one ? `${one.name} of ${provider.name}` : `Another key of ${provider.name}`} close="Close" onClose={() => { if (state.busy === undefined) onClose() }}
    footer={<Footer state={state} idle="Save" busy={one ? 'Saving…' : 'Asking…'} disabled={!ready} onClose={() => onClose()} onSubmit={save} />}>
    <form onSubmit={save}>
      {one === undefined && <Labelled label="Key" type="password" value={secret} onChange={setSecret} autoComplete="off" data-modal-autofocus="" />}
      {!named && <Labelled label="Name" value={name} onChange={setName} placeholder="Work" autoComplete="off" maxLength={40} {...one && { 'data-modal-autofocus': '' }} />}
      <button type="submit" hidden /></form>
    {keys.routes.length > 0 ? <Row title="Its route" hint={chosen?.says ?? `As you chose it at ${provider.name} for this key. It says what a call costs.`}>
      <Select label="Its route" value={chosen ? route : NONE} onChange={choose} options={[{ id: NONE, label: 'Not known' }, ...keys.routes.map(({ id, factor }) => ({ id, label: `${capital(id)}, ${ofList(factor)}` }))]} /></Row>
      : !first && <p className="hui-kit-hint">{`${provider.name} publishes no routes. This name stands behind ${provider.name} wherever its models are shown.`}</p>}
    <fieldset className="hui-pv-asked"><legend>Models it is for</legend>
      {models.map(({ id, name }) => { const price = chosen?.prices[id]
        return <label key={id} className="hui-pv-found"><input type="checkbox" disabled={!open(id)} checked={open(id) && on.has(id)} onChange={() => turn(id)} />
          <span className="hui-pv-name">{name ?? id}{!open(id) && <span className="hui-kit-hint">Not on this route</span>}</span>{price && <span className="hui-kit-hint">{[price.miss, price.hit, price.output].map(n => `$${dollars(n)}`).join(' · ')}</span>}</label> })}</fieldset>
    {one === undefined && <p className="hui-kit-hint">Hookah asks the first of them for one word with this key. dsh keeps the key, like the first one.</p>}
  </Dialog>
}

function Replace({ provider, one, source, onClose }) {
  const [secret, setSecret] = useState(''), [state, send] = useSend(source)
  const save = async event => { event?.preventDefault(); if (secret.trim() !== '' && state.busy === undefined && await send('key', { provider: provider.id, id: one.id, secret })) onClose() }
  return <Dialog title={`New key for ${one.name}`} close="Close" onClose={() => { if (state.busy === undefined) onClose() }} footer={<Footer state={state} idle="Save" busy="Asking…" disabled={secret.trim() === ''} onClose={onClose} onSubmit={save} />}>
    <form onSubmit={save}><Field label="New key" type="password" value={secret} onChange={setSecret} autoComplete="off" data-modal-autofocus="" /></form>
    <p className="hui-kit-hint">It takes the place of the one dsh keeps now, which cannot be brought back from here.</p>
  </Dialog>
}

function Remove({ provider, one, source, onClose, onGone }) {
  const [state, send] = useSend(source), busy = state.busy !== undefined
  const remove = async () => { if (await send('unkey', { provider: provider.id, id: one.id })) { onClose(); onGone() } }
  return <Dialog title={`Remove the key ${one.name}?`} close="Close" onClose={() => { if (!busy) onClose() }} footer={<>
    {state.error && <Failed>{state.error}</Failed>}<Act busy={busy} onClick={onClose}>Cancel</Act><Act kind="main" danger busy={busy} onClick={remove}>{busy ? 'Removing…' : 'Remove'}</Act></>}>
    <p>{`dsh forgets this key. Models no other key is for are asked with the first one. ${provider.name} itself still takes the key until you delete it there.`}</p>
  </Dialog>
}

/** `asked` counts the dialogs that were opened: what a check said holds until the next one. */
function Key({ provider, one, can, replaces, source, asked, onDo }) {
  const { keys } = provider, [was, run] = useRun(), [at, setAt] = useState(asked), state = at === asked ? was : {}, name = id => provider.models.find(model => model.id === id)?.name ?? id
  const check = () => { setAt(asked); return run('check', async () => { const { why } = await question('ping', { provider: provider.id, key: one.id }); if (why) throw new Error(why) }) }
  return <><div className="hui-pv-format">
    <div><span>{one.name}</span><p className="hui-kit-hint">{one.models.length === 0 ? 'For none of the models' : whoText(one.models.map(id => ({ name: name(id) })), one.models.length === provider.models.length)}</p>
      {one.also && <p className="hui-kit-hint">{`Also asked for ${one.also.map(name).join(', ')}, which no key is for`}</p>}
      {one.route && <p className="hui-kit-hint">{routeText(keys, one.route)}</p>}
      {one.missing && <p className="hui-kit-hint" data-bad="">dsh does not have this key here. Replace it</p>}
      <span role="status" className="hui-kit-hint">{state.busy ? 'Asking…' : state.done && 'It answers'}</span></div>
    {can && <More label={`More about the key ${one.name}`} items={[
      { id: 'change', label: keys.routes.length > 0 ? 'Change route and models…' : 'Change name and models…', run: () => onDo('change') },
      replaces && (one.id === '' || one.models.length > 0) && { id: 'replace', label: 'Replace the key…', run: () => onDo('replace') },
      one.models.length > 0 && !one.missing && { id: 'check', label: 'Check it', hint: 'One word, less than a cent', run: check },
      'line',
      one.id !== '' && { id: 'remove', label: 'Remove…', hint: 'dsh forgets this key', danger: true, run: () => onDo('remove') },
    ]} />}
  </div>{state.error && <Failed>{state.error}</Failed>}</>
}

/** `single` is the row of a provider with one key, `onReplace` opens the dialog of the first one, where dsh lets it be replaced. */
export function Keys({ provider, keyed, source, can, single, onReplace, onGone }) {
  const [first, ...more] = provider.keys.list, list = [{ ...first, ...!keyed && { missing: true } }, ...more], [dialog, setDialog] = useState(undefined), [asked, setAsked] = useState(0)
  const act = one => what => { setAsked(asked + 1); if (what === 'replace' && one.id === '') onReplace(); else setDialog({ what, one }) }
  // One key has no line of its own until something is said of it.
  const lines = ({ name, route }) => more.length > 0 || route !== undefined || name !== 'First key', several = lines(first)
  // Where a single key gets its line or loses it, the button that was pressed is gone.
  const close = done => { setDialog(undefined); if (done && dialog.one?.id === '' && lines(done) !== several) onGone() }
  return <section aria-label={`Keys of ${provider.name}`}>
    {several ? <><div className="hui-pv-formats"><span>Keys<About of="Keys">{HOW}</About></span></div>
      {list.map(one => <Key key={one.id} provider={provider} one={one} can={can} source={source} asked={asked} replaces={one.id !== '' || onReplace !== undefined} onDo={act(one)} />)}</> : single}
    {can && <div className="hui-pv-adds">
    {provider.models.length > 0 && <Button kind="quiet" className="hui-pv-plus" icon={<IconPlusOutlineRegular />} aria-haspopup="dialog" onClick={() => setDialog({ what: 'add' })}>Add a key</Button>}
    {!several && provider.keys.routes.length > 0 && <Button kind="quiet" aria-haspopup="dialog" onClick={() => act(list[0])('change')}>Say its route</Button>}</div>}
    {['add', 'change'].includes(dialog?.what) && <KeyForm provider={provider} one={dialog.one} source={source} onClose={close} />}
    {dialog?.what === 'replace' && <Replace provider={provider} one={dialog.one} source={source} onClose={close} />}
    {dialog?.what === 'remove' && <Remove provider={provider} one={dialog.one} source={source} onClose={close} onGone={onGone} />}
  </section>
}
