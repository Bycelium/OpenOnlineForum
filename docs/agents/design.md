# Interface design review

- Use white surfaces, dark blue-grey text, subtle gray dividers, and Oxford blue (`#21456C`) for actions, selection, and focus. Use the system font stack and a consistent type scale.
- Place the full-width Oxford blue banner directly below the site header, flush with the header and viewport edges. Align the banner content with the page content and use this placement on directory, forum, and form pages.
- Put the person’s next action and the content they need to act near the top. Use headings, alignment, and dividers to group related content. Let names and titles stay legible at narrow widths.
- Label controls with the action they perform. Use icons for recognizable actions or states. Keep copy focused on the task and give errors and empty states concrete language.
- Make each forum directory row and each collapsed proposal row a full-width native link. Use titles without underlines and show clear hover and keyboard focus states across the row. Keep the controls inside an expanded proposal independent of the row link.
- Show **Create a forum** and **Propose a session** at the end of their lists for signed-in and signed-out visitors. Use full-width action rows with a leading plus icon. An empty list shows just its action row.
- Keep actions visible when they require an account. Ask signed-out visitors to sign in when they select the action, then take them directly to the intended task.
- Use **Sign in** and **Sign out** for account actions. Show demo account choices on the sign-in page.
- Exercise the flow with realistic content at narrow and wide widths. Check keyboard operation, visible focus, error feedback, and reduced motion. Check public access and author controls before and after signing out in the same browser.
