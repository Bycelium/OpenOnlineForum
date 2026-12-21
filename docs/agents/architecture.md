# Architecture

Load the current authoritative aggregate through a repository port before applying command rules. Repositories enforce invariants when saving concurrent commands. Give query use cases independent read ports and response types suited to each view. Queries can read a projection or compose data from several sources. Keep them read-only and use the authoritative aggregate when a command needs to make a decision.

Group actions in verb-object folders under `use_cases/` that mirror the documented use cases. Keep action-specific styles and permission checks with their action, and import directly from the owning module. Keep repository contracts in `ports/` and their implementations in `adapters/`. Entry points supply the repository, and use cases depend on its contract.

Use `app/` for page composition, navigation, and public URLs.

Keep shared session rules and talk-specific rules with their domain concepts, independent of React. If another session format is agreed, give it its own journey test as its rules emerge. Reserve `components/` for reusable components with multiple callers. Avoid catch-all `shared/` and `ui/` folders.

Keep demo-only code, including simulated sign-in and demo server setup, outside the main application. Trace supported entry points and consumers when removing unused code, and remove its dedicated support code and tests.
