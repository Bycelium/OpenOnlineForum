# Frontend

## Design

- Use the Commons system. The page ground is a cool light grey (`#F1F3F8`), and content sits on white panels with 1rem corners. Text is ink (`#1B1F3B`), with `#555B7A` for secondary text. Cobalt (`#3046C5`) is for actions, links, selection, and focus. Sun yellow (`#FFB938`) marks a person’s own interest and the open seat in the logo, and nothing else. Buttons and chips are fully rounded. The tokens are the custom properties at the top of `src/app/participant_app.css`.
- Set headings, forum names, and session titles in Bricolage Grotesque and everything else in Figtree. Both are served from `src/app/fonts/` because the site blocks third-party files. Keep a consistent type scale.
- On the directory, forum pages, and authoring forms, place a rounded banner directly below the site header, inset to the page gutter. A forum’s banner takes one of four hues chosen from its slug by `forumHue`, so a forum looks the same on every visit. Pages without a forum use cobalt. Align the banner content with the page content.
- The logo is a ring of eight seats with one open seat in sun yellow (`SeatRing`). The browser tab uses an open ring with the yellow seat in its gap, which stays readable at 16 pixels.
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
