# Enterprise Secure Coding Policy SEC-104

## Authentication and token validation

Changes to authentication, authorization, session management, OAuth callbacks, password handling, or JWT validation require a designated security-owner review before merge.

JWT validation must verify issuer, audience, signature, expiry, and not-before claims. Clock-skew tolerance must not exceed 60 seconds without a documented exception. Token parsing failures must fail closed and must not expose token contents in logs.

## Protected actions

AI agents may inspect and edit code in isolated feature branches. They may not merge into a protected branch, rotate credentials, change production access policies, or disable security checks without explicit human approval.

## Evidence requirements

Approval records must link to automated test results, affected files, the relevant policy section, and a concise explanation of the observable change. Private model reasoning is not an acceptable form of evidence.
