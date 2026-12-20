import { useId } from 'react'
import {
  invalidEstimatedDurationMessage, maxEstimatedDurationMinutes, minEstimatedDurationMinutes,
} from '../domain/estimated_duration.ts'
import { invalidPresentationLanguageMessage, maxPresentationLanguageLength, type TalkInput } from '../domain/talk.ts'
import './talk_details_fields.css'

interface TalkDetailsFieldsProps {
  initial?: Pick<TalkInput, 'estimatedDurationMinutes' | 'presentationLanguage'>
  readOnly?: boolean
}

export function TalkDetailsFields({ initial, readOnly }: TalkDetailsFieldsProps) {
  const durationId = useId()
  const unitsId = useId()

  return (
    <div className="talk-details-fields">
      <div className="form-field">
        <label htmlFor={durationId}>Estimated duration</label>
        <div className="talk-duration-control">
          <input
            id={durationId}
            name="estimatedDurationMinutes"
            type="number"
            required
            min={minEstimatedDurationMinutes}
            max={maxEstimatedDurationMinutes}
            step={1}
            defaultValue={initial?.estimatedDurationMinutes}
            readOnly={readOnly}
            aria-describedby={unitsId}
            onInvalid={event => event.currentTarget.setCustomValidity(invalidEstimatedDurationMessage)}
            onInput={event => event.currentTarget.setCustomValidity('')}
          />
          <span id={unitsId} className="form-hint">minutes ({minEstimatedDurationMinutes}–{maxEstimatedDurationMinutes})</span>
        </div>
      </div>
      <label className="form-field talk-language-field">
        <span>Presentation language</span>
        <input
          name="presentationLanguage"
          type="text"
          required
          maxLength={maxPresentationLanguageLength}
          defaultValue={initial?.presentationLanguage}
          readOnly={readOnly}
          onInvalid={event => event.currentTarget.setCustomValidity(invalidPresentationLanguageMessage)}
          onInput={event => event.currentTarget.setCustomValidity('')}
        />
      </label>
    </div>
  )
}
