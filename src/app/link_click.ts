type LinkClick = Pick<MouseEvent, 'defaultPrevented' | 'button' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'> & {
  currentTarget: Pick<HTMLAnchorElement, 'target' | 'hasAttribute'>
}

export function isPlainLinkClick(event: LinkClick) {
  const { currentTarget } = event
  return !event.defaultPrevented && event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
    && (!currentTarget.target || currentTarget.target.toLowerCase() === '_self') && !currentTarget.hasAttribute('download')
}
