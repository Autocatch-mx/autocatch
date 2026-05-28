# Installation Guide

## Prerequisites

- Docker Engine 24+ with Compose v2
- A server with public static IP address
- Port 25 open (inbound and outbound)
- A domain name with DNS control

## Step 1: DNS Configuration

Set up these DNS records for your domain (replace `example.com` with your domain):

| Type | Name | Value |
|------|------|-------|
| MX | `@` | `mx1.example.com` (priority 10) |
| A | `mx1` | `<your-server-ip>` |
| PTR | `<your-ip>` | `mx1.example.com` |
| TXT (SPF) | `@` | `v=spf1 mx ~all` |

## Step 2: Deploy

```bash
docker run -d --name openautocatch \
  -p 25:25 \
  -v maildata:/app/data \
  -e OA_HOSTNAME=mx1.example.com \
  ghcr.io/openautocatch/mta:latest
```

## Step 3: Configure DKIM

Generate DKIM keys:

```bash
docker exec openautocatch_mta rspamadm dkim_keygen \
  -d example.com -s ac1 --outpath /app/data/dkim/
```

Publish the public key as a DNS TXT record:

| Type | Name | Value |
|------|------|-------|
| TXT | `ac1._domainkey.example.com` | (contents of `/app/data/dkim/example.com.ac1.txt`) |

Also configure DMARC:

| Type | Name | Value |
|------|------|-------|
| TXT | `_dmarc.example.com` | `v=DMARC1; p=quarantine; sp=quarantine; rua=mailto:postmaster@example.com` |

## Step 4: TLS (Recommended)

Mount Let's Encrypt certificates:

```bash
docker run -d --name openautocatch \
  -p 25:25 \
  -v maildata:/app/data \
  -v /etc/letsencrypt/live/example.com/:/etc/ssl/postfix/:ro \
  ghcr.io/openautocatch/mta:latest
```

## Step 5: Verify

```bash
# Check the logs
docker logs -f openautocatch_mta

# Send a test email
echo "Test" | mail -s "Hello" test@example.com

# Check stored email
ls /var/lib/docker/volumes/maildata/_data/mail/example.com/test/new/
```

## Upgrading

```bash
docker pull ghcr.io/openautocatch/mta:latest
docker stop openautocatch_mta
docker rm openautocatch_mta
docker run ... (same as above)
```

## Troubleshooting

**No email received**:
- Check `docker logs openautocatch_mta`
- Verify MX record resolves to your server IP
- Ensure port 25 is not firewalled
- Check Postfix status: `docker exec openautocatch_mta postfix status`

**Emails being rejected**:
- Check Rspamd log for spam scores
- Verify DNS (SPF, DKIM, DMARC) records
- Check greylisting delays
