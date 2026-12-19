import type { Format } from '../open_forum/model'
import type { GlobalBlock } from '../view_programme/model'
import './category_label.css'

type Category = Format | GlobalBlock['kind']

const categoryNames: Record<Category, string> = {
  talk: 'Talk',
  poster: 'Poster',
  workshop: 'Workshop',
  panel: 'Panel',
  opening: 'Opening',
  plenary: 'Plenary',
  closing: 'Conclusion',
  break: 'Break',
}

export function categoryName(category: Category) {
  return categoryNames[category]
}

export function CategoryLabel({ category }: { category: Category }) {
  return <span className="category-label" data-category={category}>{categoryName(category)}</span>
}
