# Frontend

## Design

- Use white surfaces, dark blue-grey text, subtle gray dividers, and Oxford blue (`#21456C`) for actions, selection, and focus. Use the system font stack and a consistent type scale.
- On the directory, forum pages, and authoring forms, place the full-width Oxford blue banner directly below the site header, flush with the header and viewport edges. Align the banner content with the page content.
- Put the person’s next action and the content they need to act near the top. Use headings, alignment, and dividers to group related content. Let names and titles stay legible at narrow widths.
- Label controls with the action they perform. Use icons for recognizable actions or states. Keep copy focused on the task and give errors and empty states concrete language.
- Make directory and collapsed session links fill their rows. Use titles without underlines and show hover and keyboard focus states across the row. Keep expanded-session controls independent of the row link. Follow the action-row behavior in [Browse forums](../use_cases/browse_forums.md) and [Browse sessions](../use_cases/browse_sessions.md).
- Title the session form **Add a session**. Use a whole-minute number field for estimated duration and a single-line text field for presentation language. Follow [Publish a talk](../use_cases/publish_talk.md) for field labels and validation.
- In expanded sessions, show duration and language side by side when space allows, and stack them on narrow screens. Follow [Edit a talk](../use_cases/edit_talk.md) and [Share a session](../use_cases/share_session.md) for inline controls and recovery.
- Keep **Create a forum** and **Add a session** visible to signed-out visitors and follow the [sign-in flow for those actions](../use_cases/sign_in_with_atproto.md#sign-in-after-choosing-a-protected-action). For the author-only **Edit session** control, follow the [public-session sign-out behavior](../use_cases/sign_out.md#sign-out-from-a-public-session).
- Exercise affected flows with realistic content at narrow and wide widths. Check keyboard operation, visible focus, error feedback, and reduced motion where relevant. For changes affecting account state or author controls, check public access and author controls before and after signing out in the same browser.

## Loading and navigation

Start the request immediately when navigation or selection needs data the app has yet to load. Show what is already known, such as the selected forum's name and description, while the rest loads. Provide an accessible loading status as soon as work begins. When a request may be slow, delay visual skeletons briefly so fast responses avoid a distracting flash. Match placeholders to the content they represent and preserve the surrounding layout. Hide decorative placeholders from assistive technology and respect reduced motion.

Fetch a forum’s session list when the reader opens that forum, and fetch session details when the reader opens the session. Guard against late responses from a previous selection replacing the current page. Keep request errors close to the affected content and provide a retry when recovery is possible.

Use native links and preserve ordinary browser behavior, including modified clicks and opening links in a new tab. For in-page navigation, maintain meaningful URLs, Back and Forward, focus, and scroll position. Keep stable page regions in place where possible.

For affected flows that fetch data, check both prompt and held responses in the browser. Verify known content, accessible loading status, delayed placeholders, and successful replacement where the view uses them. Check errors, retry, request counts, and navigation away while a request is pending when the change affects those paths. Exercise direct links, history, keyboard focus, and scroll restoration for the navigation behavior being changed.
