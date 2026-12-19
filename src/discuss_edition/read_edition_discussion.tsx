import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import type { Profile } from '../open_forum/model'
import { editionStage } from '../plan_edition/edition_stage'
import { Icon } from '../shared/icon'
import type { ForumEvent } from '../view_programme/model'
import { linkCommentText } from './link_comment_text'
import './read_edition_discussion.css'

export function EditionDiscussionButton({ edition, open }: { edition: ForumEvent; open: () => void }) {
  const count = edition.comments?.length ?? 0
  return <button type="button" className="forum-button edition-discussion-button" aria-haspopup="dialog" onClick={open}>
    <Icon name="comment" size={16} /> Discussion <span>({count})</span>
  </button>
}

function EditionCommentForm({ post }: { post: (text: string) => Promise<boolean> }) {
  const id = useId()
  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (posting || !text.trim()) return
    setPosting(true)
    try {
      if (await post(text)) setText('')
    } finally {
      setPosting(false)
    }
  }

  return <form className="forum-form edition-comment-form" onSubmit={submit}>
    <label htmlFor={id}>Add a comment</label>
    <textarea id={id} rows={3} value={text} readOnly={posting} required maxLength={2000}
      onChange={event => setText(event.currentTarget.value)} />
    <button className="forum-button primary" disabled={posting || !text.trim()}>Post comment</button>
  </form>
}

export function EditionDiscussion({ edition, profiles, actor, now, zone, identify, post }: {
  edition: ForumEvent
  profiles: Profile[]
  actor: Profile | null
  now: number
  zone: string
  identify: () => void
  post: (editionId: string, actorId: string, text: string) => Promise<boolean>
}) {
  const stage = editionStage(edition, now)
  const comments = (edition.comments ?? []).toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' })

  return <div className="edition-discussion">
    <p className="edition-discussion-note">Meeting links shared here are participant suggestions. The programme shows the official venue link.</p>
    {comments.length ? <ol className="edition-discussion-comments" aria-label="Edition comments">
      {comments.map(comment => <li key={comment.id}>
        <div className="edition-comment-heading">
          <strong>{profiles.find(profile => profile.id === comment.personId)?.name ?? comment.personId}</strong>
          <time dateTime={comment.createdAt}>{date.format(new Date(comment.createdAt))}</time>
        </div>
        <p className="edition-comment-text">{linkCommentText(comment.text).map(({ text, href }, index) => href
          ? <a href={href} key={index} target="_blank" rel="noopener noreferrer ugc">{text}</a>
          : text)}</p>
      </li>)}
    </ol> : <p className="edition-discussion-note">No comments yet.</p>}
    {stage === 'past' ? <p className="edition-discussion-note">This discussion is read-only.</p> : actor
      ? <EditionCommentForm key={`${edition.id}/${actor.id}`} post={text => post(edition.id, actor.id, text)} />
      : <button type="button" className="forum-button" onClick={identify}>Sign in to comment</button>}
  </div>
}
