# Documentation index

This index is the source of truth for where each operational and handoff
document lives. It was added for GitHub issue #144 after comparing the
repository with the Team BVoA Jira documentation and handoff backlog.

## Conventions

- Active project documents use upper-snake-case Markdown filenames, for
  example `OPERATIONS_GUIDE.md`.
- Historic feedback files retain their supplied filenames so that their source
  references stay recognizable.
- Shell scripts use lowercase kebab-case; screenshots use lowercase
  descriptive filenames and are grouped by workflow.
- Text files are UTF-8 with LF line endings and a final newline, as enforced
  by [`.editorconfig`](../.editorconfig). Markdown is exempt from automatic
  trailing-whitespace removal because two spaces can represent an intentional
  line break.

## Jira delivery map

| Jira work item | Repository document(s) | Delivery state |
| --- | --- | --- |
| SCRUM-160 — staging deployment and backups | [DEPLOYMENT.md](DEPLOYMENT.md), [STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md), [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md) | Present |
| SCRUM-166 — repeatable staging release | [STAGING_AND_RELEASES.md](STAGING_AND_RELEASES.md) | Present |
| SCRUM-173 — recovery hardening | [DATABASE_SCHEMA_AND_OPERATIONS.md](DATABASE_SCHEMA_AND_OPERATIONS.md), [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md), [DEPLOYMENT_WALKTHROUGH_SIGNOFF.md](DEPLOYMENT_WALKTHROUGH_SIGNOFF.md) | Present |
| SCRUM-176 / SCRUM-182 — schema, migrations, and data handling | [DATABASE_SCHEMA_AND_OPERATIONS.md](DATABASE_SCHEMA_AND_OPERATIONS.md), [DEPLOYMENT.md](DEPLOYMENT.md) | Present |
| SCRUM-177 / SCRUM-183 — staff training and UI documentation | [STAFF_USER_GUIDE.md](STAFF_USER_GUIDE.md) | Present; collect additional workflow screenshots before declaring the Jira items complete |
| SCRUM-179 — operations and deployment guide | [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md) | Present |
| SCRUM-180 / SCRUM-184 — acceptance demonstration and results | [WORKFLOW_ACCEPTANCE_CHECKLIST.md](WORKFLOW_ACCEPTANCE_CHECKLIST.md), [END_TO_END_TEST_RESULTS.md](END_TO_END_TEST_RESULTS.md) | Present; acceptance remains a stakeholder activity |
| SCRUM-185 / SCRUM-186 — handoff and repository transfer | [HANDOFF.md](HANDOFF.md), [DEPLOYMENT_WALKTHROUGH_SIGNOFF.md](DEPLOYMENT_WALKTHROUGH_SIGNOFF.md) | Present |

## Entry points

- Developers: [LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md) and
  [TESTING.md](TESTING.md).
- Staff: [STAFF_USER_GUIDE.md](STAFF_USER_GUIDE.md).
- Operators: [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md).
- Client handoff: [HANDOFF.md](HANDOFF.md) and
  [DEPLOYMENT_WALKTHROUGH_SIGNOFF.md](DEPLOYMENT_WALKTHROUGH_SIGNOFF.md).
