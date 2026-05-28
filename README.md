                                                                      
                                                                      
                                                                █     
          ██            █                           █           █     
  ░█ █    ██            █                           █           █     
  ▒▒░█   ▒██▒  █   █  █████   ███    ▓██▒  ░███░  █████   ▓██▒  █▒██▒ 
▒██████  ▓▒▒▓  █   █    █    █▓ ▓█  ▓█  ▓  █▒ ▒█    █    ▓█  ▓  █▓ ▒█ 
  █ █▒   █░░█  █   █    █    █   █  █░         █    █    █░     █   █ 
 ░█ █    █  █  █   █    █    █   █  █      ▒████    █    █      █   █ 
██████▒ ▒████▒ █   █    █    █   █  █░     █▒  █    █    █░     █   █ 
 █░▒▓   ▓▒  ▒▓ █▒ ▓█    █░   █▓ ▓█  ▓█  ▓  █░ ▓█    █░   ▓█  ▓  █   █ 
 █ █▒   █░  ░█ ▒██▒█    ▒██   ███    ▓██▒  ▒██▒█    ▒██   ▓██▒  █   █ 
                                                                      
                                                                      
                                                                  

# OpenAutocatch

**Production-grade catch-all MTA with Maildir storage and spam filtering.**

[![CI](https://github.com/openautocatch/mta/actions/workflows/ci.yml/badge.svg)](https://github.com/openautocatch/mta/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Docker Pulls](https://img.shields.io/docker/pulls/openautocatch/mta)](https://hub.docker.com/r/openautocatch/mta)

OpenAutocatch is a self-contained Docker-based mail server that accepts email for any domain via port 25, filters spam with Rspamd, and stores messages as `.eml` files in Maildir format. It is designed for **production use** — security-hardened, DNSSEC-validating, and ready to run behind your MX record.

---

## Features

- **Catch-all**: Accepts email for any domain and any recipient
- **Maildir storage**: Each email stored as a standard `.eml` file — browsable with any email client
- **Spam filtering**: Rspamd with greylisting, RBL checks, and custom scoring rules
- **Postscreen**: First-line bot blocking before SMTP handshake
- **DNSSEC**: Runs local Unbound resolver for authenticated DNS lookups
- **Rate limiting**: Connection and message rate limits per client
- **Attachment control**: Configurable size limits with automatic inline replacement
- **TLS optional**: Opportunistic STARTTLS when certificates are mounted
- **Webhook optional**: Forward parsed emails to an HTTP endpoint
- **DKIM/ARC signing**: Sign outbound forwarded mail (Rspamd-managed)

## Quick Start

```bash
docker run -d --name openautocatch \
  -p 25:25 \
  -v maildata:/app/data \
  ghcr.io/openautocatch/mta:latest
```

Point your domain's MX record to the host and start receiving email. Stored messages live in `/app/data/mail/{domain}/{user}/new/` on the `maildata` volume.

### docker-compose.yml

```yaml
version: '3.8'
services:
  mta:
    image: ghcr.io/openautocatch/mta:latest
    container_name: openautocatch_mta
    ports:
      - "25:25"
    volumes:
      - maildata:/app/data
    environment:
      - OA_HOSTNAME=mx1.example.com
      - OA_ATTACHMENT_SIZE_LIMIT=10485760
    restart: unless-stopped

volumes:
  maildata:
```

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `OA_STORAGE_DIR` | `/app/data/mail` | Base path for Maildir storage |
| `OA_MAX_EMAIL_SIZE` | `104857600` | Maximum incoming email size (bytes) |
| `OA_ATTACHMENT_SIZE_LIMIT` | `0` | Max attachment size (0 = unlimited) |
| `OA_HOSTNAME` | `mx1.example.com` | Server hostname (HELO/EHLO) |
| `OA_WEBHOOK_URL` | (unset) | HTTP endpoint for email forwarding |
| `OA_WEBHOOK_SECRET` | (unset) | HMAC-SHA256 secret for webhook auth |

### TLS

Mount certificates and enable STARTTLS:

```yaml
volumes:
  - /etc/letsencrypt/live/example.com/:/etc/ssl/postfix/:ro
evironment:
  - OA_TLS_ENABLED=true
```

### Webhook Delivery

```yaml
eenvironment:
  - OA_WEBHOOK_URL=http://app:3000/ingest
  - OA_WEBHOOK_SECRET=your-hmac-secret
```

## Storage Layout

```
/app/data/
  mail/
    example.com/
      alice/
        new/          # New messages (unread)
        cur/          # Seen messages
        tmp/          # Temporary delivery files
      bob/
        new/
        cur/
        tmp/
  dkim/               # DKIM signing keys (auto-generated)
```

## Security

- **Not an open relay**: Only `mynetworks` (Docker bridge + localhost) may relay
- **Postscreen**: Pre-SMTP bot detection with Spamhaus RBLs
- **Rspamd**: Full DKIM, SPF, DMARC verification; greylisting; custom Lua rules
- **DNSSEC**: Local Unbound resolver validates all DNS lookups
- **Rate limiting**: Connection, message, and recipient limits per client
- **No bounce backscatter**: `bounce_queue_lifetime = 0`, `notify_classes =`

## Production Checklist

1. Set a **static public IP** and configure rDNS (PTR record)
2. Point your **MX record** to the server
3. Publish **SPF**, **DKIM**, and **DMARC** DNS records
4. Mount **Let's Encrypt** or other TLS certificates (optional but recommended)
5. Generate DKIM keys: `docker exec openautocatch_mta rspamadm dkim_keygen -d example.com -s ac1`
6. Publish the DKIM public key from `/app/data/dkim/example.com.ac1.txt`
7. Set `OA_ATTACHMENT_SIZE_LIMIT` appropriate for your use case

## Architecture

```
Internet (port 25)
  → Postscreen (bot filter)
    → Postfix (catch-all virtual domains)
      → Rspamd milter (spam scan, headers)
        → Pipe handler (Node.js)
          → Maildir storage (.eml files)
          → (Optional) Webhook delivery
```

## License

Apache 2.0 — see [LICENSE](LICENSE).
