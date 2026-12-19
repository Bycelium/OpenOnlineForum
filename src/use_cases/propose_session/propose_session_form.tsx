import { SubmitForm } from '../../components/submit_form.tsx'
import { sessionFormatLabels, sessionFormats } from '../../domain/session_proposal.ts'
import { maxProposalTitleLength, maxProposalAbstractLength, type ProposeSessionInput } from './propose_session.ts'
import './propose_session_form.css'

export function ProposeSessionForm({ publish }: { publish: (input: ProposeSessionInput) => Promise<void> }) {
  return (
    <SubmitForm
      action="Publish proposal"
      pendingAction="Publishing proposal…"
      failure="The proposal could not be published. Try again."
      submit={fields => publish({
        title: String(fields.get('title') ?? ''),
        format: String(fields.get('format') ?? ''),
        abstract: String(fields.get('abstract') ?? ''),
        speakerCredits: String(fields.get('speakerCredits') ?? ''),
      })}
    >
      <label className="form-field">
        <span>Session title</span>
        <input name="title" required maxLength={maxProposalTitleLength} />
      </label>
      <fieldset className="format-field">
        <legend>Format</legend>
        <div className="format-options">
          {sessionFormats.map(format => (
            <label className="format-option" key={format}>
              <input type="radio" name="format" value={format} required />
              {sessionFormatLabels[format]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="form-field">
        <span>Abstract</span>
        <textarea name="abstract" rows={5} required maxLength={maxProposalAbstractLength} />
      </label>
      <label className="form-field">
        <span>Speaker credits <span className="optional">(optional)</span></span>
        <input name="speakerCredits" aria-describedby="speaker-credits-hint" />
        <span className="form-hint" id="speaker-credits-hint">List speaker names and affiliations as you want them to appear.</span>
      </label>
    </SubmitForm>
  )
}
