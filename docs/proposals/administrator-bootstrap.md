# Proposed first-administrator setup

An application needs an initial administrator, but public registration must never
be able to choose that role. The bootstrap component is a proposal for a restricted
local operator command. It is not exposed as an endpoint, is not wired to a database
and has no executable command yet.

The component requires an explicit confirmation value, checks the same proposed
input rules as member registration and hashes the password before calling storage.
The real storage adapter must use one shared database transaction and locking
strategy to ensure concurrent bootstrap attempts cannot create multiple initial
administrators. It must also enforce email uniqueness and record a suitable audit
event. A provisional SQL adapter shares the administrator-change advisory lock;
it has only been tested with an in-memory database. An existing administrator, including an inactive one, must prevent ordinary
bootstrap; recovery is a separate, authorized procedure to agree with the team.

Before use, agree who can run the command and on which environments. Read the
password through an appropriate secret input mechanism, not command arguments,
logs, source code, screenshots or chat. The confirmation text is a deliberate
action check, not authentication or an access-control mechanism. Add tests on a
disposable database for simultaneous attempts, audit rollback and recovery rules.
