import { SubmitForm } from '../../components/submit_form.tsx'
import { maxForumNameLength, maxForumDescriptionLength, type CreateForumInput } from './create_forum.ts'

export function CreateForumForm({ create }: { create: (input: CreateForumInput) => Promise<void> }) {
  return (
    <SubmitForm
      action="Create forum"
      pendingAction="Creating forum…"
      failure="The forum could not be created. Try again."
      submit={fields => create({
        name: String(fields.get('name') ?? ''),
        description: String(fields.get('description') ?? ''),
      })}
    >
      <label className="form-field">
        <span>Forum name</span>
        <input name="name" required maxLength={maxForumNameLength} />
      </label>
      <label className="form-field">
        <span>Founding description <span className="optional">(optional)</span></span>
        <textarea name="description" rows={4} maxLength={maxForumDescriptionLength} />
      </label>
    </SubmitForm>
  )
}
