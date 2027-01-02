// What the dialogs of this page share.
import { Button, Failed, Field } from '../../../kit/kit.jsx'
import { useRun } from './run.js'

/** A button that keeps the keyboard while something runs: a press then does nothing. */
export const Act = ({ busy, onClick, ...rest }) => <Button aria-disabled={busy || undefined} onClick={busy ? undefined : onClick} {...rest} />

/** A field with its name above it, for a dialog with more than one. */
export const Labelled = ({ label, hint, ...rest }) => <div className="hui-pv-field"><span aria-hidden="true">{label}</span><Field label={label} {...rest} />{hint && <p className="hui-kit-hint">{hint}</p>}</div>

/** One thing sent at a time: [{ busy, error, done }, send], where send answers true once it is done. */
export function useSend(source) {
  const [state, run] = useRun()
  return [state, (path, body) => run(path, () => source.send(path, body))]
}

export const Footer = ({ state, idle, busy, disabled, onClose, onSubmit }) => <>
  {state.error && <Failed>{state.error}</Failed>}
  <Act busy={state.busy !== undefined} onClick={onClose}>Cancel</Act>
  <Act kind="main" busy={state.busy !== undefined} disabled={disabled} onClick={onSubmit}>{state.busy === undefined ? idle : busy}</Act>
</>
