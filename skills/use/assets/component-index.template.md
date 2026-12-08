# Component index

Every shared component, by job. Read this before deciding a component doesn't exist. Primitives in `<ui folder>` know nothing about the product. Patterns in `<patterns folder>` compose primitives into one way the product reads or behaves. The signature component in `<signature folder>` is built for the core job.

Rules (Not X, use Y):

- Not a raw `<button>`, use `Button`.
- Not a colour or padding class on a primitive's `className`, use a prop or a new variant.
- Not a raw palette class (`text-gray-900`), use a semantic token (`text-ink`).

## <Job, for example Actions>

- <Name>: <what it does, in one line>. Use <Neighbour> when <cutoff>. `<import path>`

## <Job, for example Required states>

- EmptyState: nothing here yet, with one way to start. Use ErrorState when something failed. `<import path>`
- ErrorState: what failed and the fix, keeping what the person typed. `<import path>`
- Skeleton: the shape of what's loading, sized so nothing shifts when it arrives. `<import path>`
