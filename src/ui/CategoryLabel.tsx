import type { Format, GlobalBlock } from '../core/model'
import './category-label.css'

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

export function CategoryLabel({ category }: { category: Category }) {
  return <span className="category-label" data-category={category}>{categoryNames[category]}</span>
}
