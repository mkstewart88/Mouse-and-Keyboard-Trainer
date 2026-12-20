# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Input Arcade (such as a Firestore rules bypass, XSS issue, or accidental credential exposure), please **do not** open a public issue containing exploit details. Instead, contact the repository maintainer privately through GitHub Security Advisories (`Security` -> `Report a vulnerability`) and include:

- A brief description of the issue and potential impact.
- Steps to reproduce or a minimal proof of concept.
- Any suggested remediation if known.

## Security Model

- **Zero server secrets in the client**: Input Arcade is a client-side browser game. No private API keys, OAuth client secrets, or service account credentials belong in this repository.
- **Gitignored Firebase config**: `firebase-applet-config.json` and `.env*` files (except `.env.example`) are excluded from version control via `.gitignore`.
- **Database enforcement**: All Cloud Firestore reads and writes are enforced server-side by `firestore.rules`:
  - Private player profiles (`/users/{userId}`) are readable and writable only by the authenticated owner with a verified email. Listing `/users` is denied.
  - Public leaderboard collections contain zero PII (only callsign, mode, score, level, precision metric, and server timestamps).
  - Writes enforce strict field allowlists, type/range checks, immutable ownership/timestamps, and monotonic high-score updates.
- **Static production builds**: Running `npm run build` outputs only the compiled browser assets in `dist/`, excluding tests, specs, dev configs, and workspace documentation.
