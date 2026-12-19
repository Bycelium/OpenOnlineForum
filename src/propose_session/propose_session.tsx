import { useState } from 'react'
import type { FormEvent } from 'react'
import { formats } from '../open_forum/model'
import type { DeferredPanelSpeakerStatus, Format, Profile, SessionProposal } from '../open_forum/model'
import { panelSpeakerLabels } from '../browse_sessions/filter_sessions'
import { label } from '../view_programme/view_programme'

export function SessionForm({ actor, initial, submitProposal, close }: {
  actor: Profile
  initial?: SessionProposal
  submitProposal: (proposal: SessionProposal) => Promise<boolean>
  close: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [format, setFormat] = useState<Format>(initial?.format ?? 'talk')
  const [panelSpeakerChoice, setPanelSpeakerChoice] = useState<DeferredPanelSpeakerStatus | ''>(initial?.panelSpeakers ?? '')
  const [speakerCredits, setSpeakerCredits] = useState(initial?.speakerCredits ?? '')
  const panelSpeakers = format === 'panel' ? panelSpeakerChoice || undefined : undefined
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setSaving(true)
    if (await submitProposal({
      title: String(values.get('title')),
      description: String(values.get('description')),
      format, panelSpeakers,
      speakerCredits: panelSpeakers ? '' : speakerCredits,
    })) close()
    else setSaving(false)
  }
  return (
    <form className="forum-form" onSubmit={submit}>
      <label>Session title <input data-dialog-focus name="title" required maxLength={160} defaultValue={initial?.title} /></label>
      <label>Format <select value={format} onChange={change => setFormat(change.currentTarget.value as Format)}>
        {formats.map(format => <option value={format} key={format}>{label(format)}</option>)}
      </select></label>
      <label>Abstract <textarea name="description" rows={4} required maxLength={4000} defaultValue={initial?.description} /></label>
      <p>{format === 'panel' ? 'Organizing as' : 'Presenting as'} {actor.name}</p>
      {format === 'panel' && <label>Panel speakers
        <select value={panelSpeakerChoice} onChange={change => setPanelSpeakerChoice(change.currentTarget.value as DeferredPanelSpeakerStatus | '')}>
          <option value="">Speakers confirmed</option>
          <option value="undecided">{panelSpeakerLabels.undecided}</option>
          <option value="later">{panelSpeakerLabels.later}</option>
        </select>
      </label>}
      {!panelSpeakers && <label>Speaker credits (optional)
        <input name="speakerCredits" value={speakerCredits} onChange={event => setSpeakerCredits(event.currentTarget.value)} />
      </label>}
      <div className="forum-form-actions">
        <button className="forum-button primary" disabled={saving}>{initial ? 'Submit rerun proposal' : 'Submit proposal'}</button>
        <button type="button" className="forum-button subtle" onClick={close}>Cancel</button>
      </div>
    </form>
  )
}
