# Dependency maintenance

The API package temporarily overrides the Nest CLI's transitive `minimatch`
dependency to version 11.0.10 to address
[GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w).
The CLI is a development dependency. Remove the override when a compatible Nest
CLI release includes a fixed version, then rerun the audit, build, tests and
development-server startup check.
