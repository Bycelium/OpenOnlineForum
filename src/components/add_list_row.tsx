import './add_list_row.css'

export function AddListRow({ href, label }: { href: string; label: string }) {
  return (
    <li>
      <a className="list-row-link add-list-row" href={href}>
        <span className="add-list-row-plus" aria-hidden="true">+</span>
        <span>{label}</span>
      </a>
    </li>
  )
}
