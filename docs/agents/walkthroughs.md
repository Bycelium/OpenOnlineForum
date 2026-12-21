# Walkthroughs and screenshots

Give each journey its own folder under `docs/journeys/` named for the person's goal. Tell the story in its `README.md` and keep its screenshots in the adjacent `images/` folder. Use the application’s labels so a reader can follow along.

Author one browser walkthrough per shipped journey as a Playwright test tagged `@walkthrough` and use the journey folder name in `tests/ui/<journey>.spec.ts`. Reuse that walkthrough in the end-to-end suite under `tests/e2e/`. Capture before, action, or result states when they help readers understand where to find a control or how it is used. Once the page shows a useful state, use `captureWalkthrough` to capture it.

Add a matching inline Markdown image with descriptive alt text and a stable filename for every capture. Add image references while writing the journey specification. After a new or changed browser walkthrough passes, run `pnpm docs:screenshots` using the [contributor guide](../../CONTRIBUTING.md#update-walkthrough-screenshots) before reporting the work complete. Inspect the generated PNGs beside the journey README and verify that each matches its Markdown reference and depicts the intended state. Remove unused screenshots the generator reports. Commit the generated images with the walkthrough.

In the root README, introduce selected actions with headings that link to their use cases. Follow each heading with a short description of what the reader can do and an inline screenshot reused from the journey. Describe the screen in the alt text. Link to the full walkthrough after the screenshots and keep named people in the walkthrough.
