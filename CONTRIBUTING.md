# Contributing to OpenAutocatch

Thanks for your interest in contributing!

## Development Setup

```bash
git clone https://github.com/openautocatch/mta.git
cd mta
npm install
```

## Running Tests

```bash
npm test
```

## Pull Request Process

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/my-feature`)
3. Make your changes
4. Run `npm test` and ensure all tests pass
5. Commit with a [conventional commit](https://www.conventionalcommits.org/) message
6. Push and open a Pull Request

All contributions must include a `Signed-off-by` line in each commit (use `git commit -s`).

## Code Style

- 2-space indentation
- Use `const` over `let` where possible
- Use `async/await` over callbacks
- No semicolons for line-ending (JavaScript style)

## Reporting Bugs

Open an issue using the [bug report template](.github/ISSUE_TEMPLATE/bug_report.yml). Include:
- Version of OpenAutocatch
- Your docker-compose.yml (redact secrets)
- Relevant logs from `docker logs`

## Security Issues

See [SECURITY.md](SECURITY.md) for responsible disclosure.
