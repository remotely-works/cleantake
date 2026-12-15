# CleanTake Cloud projects

Teams share films as private, versioned projects in a workspace.

## Language

**Project**: A film with a stable review link and a history of saved cuts.

**Cut**: A saved version with a video, a source archive, rebuild instructions and its own feedback.

**Checkout**: An editable working folder restored from one specific cut.

## Relationships

- A **project** belongs to one workspace and has one or more **cuts**.
- A **checkout** comes from one **cut**. A revision must name the latest **cut** as its parent.
- Several **cuts** can share the same source archive. Their feedback and version identities remain distinct.
