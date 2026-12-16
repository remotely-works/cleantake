# CleanTake Cloud projects

Teams share films as private, versioned projects in a workspace.

## Language

**Connected repository**: A repository selected in the workspace’s CleanTake Cloud GitHub App installation.

**Video frequency**: A repository setting that selects automatic videos on PR open, on PR merge, daily or weekly.

**Recap**: One repository video covering all eligible PRs merged during a daily or weekly period.

**Project**: A film with a stable review link and a history of saved cuts.

**Cut**: A saved version with a video, a source archive, rebuild instructions and its own feedback.

**Checkout**: An editable working folder restored from one specific cut.

**Motion component**: A visual technique in the Nanoframes catalog. Native components run in Nanoframes. Reference-only components illustrate a technique but do not run.

**Motion pack**: A CleanTake selection of compatible components and guidance for a particular kind of film.

## Relationships

- A **motion component** can belong to several **motion packs** or none. Cloud previews show the original references, not the native adaptations.
- A **connected repository** needs separate renderer access and approval before it can produce automatic videos.
- A **recap** belongs to a repository, not to an individual PR. It uses the repository’s Slack channel or the shared default.
- A **project** belongs to one workspace and has one or more **cuts**.
- A **checkout** comes from one **cut**. A revision must name the latest **cut** as its parent.
- Several **cuts** can share the same source archive. Their feedback and version identities remain distinct.
