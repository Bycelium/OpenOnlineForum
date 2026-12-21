# Frontend

## Design

- Use white surfaces, dark blue-grey text, subtle gray dividers, and Oxford blue (`#21456C`) for actions, selection, and focus. Use the system font stack and a consistent type scale.
- Place the full-width Oxford blue banner directly below the site header, flush with the header and viewport edges. Align the banner content with the page content and use this placement on directory, forum, and form pages.
- Put the person’s next action and the content they need to act near the top. Use headings, alignment, and dividers to group related content. Let names and titles stay legible at narrow widths.
- Label controls with the action they perform. Use icons for recognizable actions or states. Keep copy focused on the task and give errors and empty states concrete language.
- Make each forum directory row and each collapsed session row a full-width native link. Use titles without underlines and show clear hover and keyboard focus states across the row. Keep the controls inside an expanded session independent of the row link.
- Show **Create a forum** and **Add a session** at the end of their lists for signed-in and signed-out visitors. Use full-width action rows with a leading plus icon. An empty list shows just its action row. Use **Add a session** as the session form title and **Publish session** as its submit action. Require **Estimated duration** in a whole-minute number field from 1 through 90, and require **Presentation language** in a single-line text field limited to 60 characters.
- In an expanded session, use **Published by** for author credit and **Collapse session** for the collapse action. Show estimated duration and presentation language side by side below the abstract when space allows, and stack them on narrow screens. Place the **Edit session** pencil immediately to the left of **Share** in the right-hand icon group. **Share** opens the **Copy link** action. When copying fails, show a **Public session link** textbox containing the address. In the edit form, keep all four content fields editable in place, left-align **Save changes** below all four fields, and place quiet **Cancel** immediately to its right.
- Keep actions visible when they require an account. Ask signed-out visitors to sign in when they select the action, then take them directly to the intended task.
- Use **Sign in** and **Sign out** for account actions. Show demo account choices on the sign-in page.
- Exercise the flow with realistic content at narrow and wide widths. Check keyboard operation, visible focus, error feedback, and reduced motion. Check public access and author controls before and after signing out in the same browser.

## Loading and navigation

Start the request as soon as someone follows a link. Show what is already known, such as the selected forum's name and description, while the rest loads. Provide an accessible loading status as soon as work begins. When a request may be slow, delay visual skeletons briefly so fast responses avoid a distracting flash. Match placeholders to the content they represent and preserve the surrounding layout. Hide decorative placeholders from assistive technology and respect reduced motion.

Fetch data at the point it is needed. Opening a forum requests that forum's sessions, and opening a session requests its details. Avoid repeat requests for information already available in the current view. Guard against late responses from a previous selection replacing the current page. Keep errors close to the affected content and provide a retry when recovery is possible.

Use native links and preserve ordinary browser behavior, including modified clicks and opening links in a new tab. For in-page navigation, maintain meaningful URLs, Back and Forward, focus, and scroll position. Keep stable page regions in place where possible.

Check interactions in the browser with both prompt and held responses. Verify that known content and accessible status appear promptly, then check delayed placeholders, successful replacement, errors and retry, request counts, and navigation away before a response arrives. Exercise direct links, history, keyboard focus, and scroll restoration where relevant.
