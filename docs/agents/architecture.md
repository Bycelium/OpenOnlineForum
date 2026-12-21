# Architecture

For commands that make decisions about existing state, load the current authoritative aggregate through a repository port. Repositories enforce invariants when saving concurrent commands. Give query use cases independent read ports and response types suited to each view. Queries can read a projection or compose data from several sources. Keep them read-only.

Group actions in verb-object folders under `src/use_cases/` that mirror the documented use cases. Keep action-specific styles and permission checks with their action, and import directly from the owning module. Keep repository contracts in `src/ports/` and their implementations in `src/adapters/`. Entry points supply the repository, and use cases depend on its contract.

Use `src/app/` for page composition, navigation, and public URLs. Keep shared session rules and talk-specific rules with their domain concepts in `src/domain/`, independent of React. Reserve `src/components/` for reusable components with multiple callers. Avoid catch-all `shared/` and `ui/` folders.

Keep demo-only code, including simulated sign-in and demo server setup, outside the main application. Trace consumers through supported entry points. When code has no application, integration, or tooling consumer, remove it together with its dedicated tests, fixtures, types, and adapters.
