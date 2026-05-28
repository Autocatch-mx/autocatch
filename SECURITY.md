# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in OpenAutocatch, please **do not** open a public issue.

Instead, send a private email to the maintainers or open a [GitHub Security Advisory](https://github.com/openautocatch/mta/security/advisories/new).

We aim to:
- Acknowledge receipt within 48 hours
- Provide an initial assessment within 5 business days
- Release a fix within 14 days of confirmation (depending on severity)

## Supported Versions

| Version | Supported |
|---------|-----------|
| 1.x     | Yes       |

## Security Posture

- **Container**: Runs as non-root user (`mailhandler`), read-only rootfs where possible
- **Postfix**: Rate-limited, postscreen-protected, no open relay
- **Rspamd**: Full DKIM/SPF/DMARC verification, greylisting, custom Lua rules
- **Dependencies**: Automated Dependabot updates for npm, Docker, and Actions
- **Scanning**: Trivy vulnerability scanning in CI
