# Security Policy

## Reporting a Vulnerability

Please do not report security vulnerabilities in public issues.

Report vulnerabilities privately by email to admin@rechly.de. For a self-hosted instance, also inform its operator through the contact address on that instance's Impressum.

Include:

- A clear description of the issue
- Steps to reproduce
- Impact assessment
- Suggested mitigations, if known

## Response Expectations

The goal is to acknowledge valid reports promptly, confirm impact, and ship a fix before public disclosure when feasible.

## Scope

This policy covers the web app, the ML service, deployment configuration committed to the repository, and any supported release artifacts.

## AI Credentials

User-supplied AI provider keys should only be stored in encrypted form. Set `AI_SETTINGS_ENCRYPTION_SECRET` in every deployment environment before enabling AI features.
