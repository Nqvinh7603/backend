---
status: hidden
title: "TLS certificate errors: expired, missing intermediate chain, wrong domain. How do you spot and fix them?"
level: mid
access: pro
order: 1620
subtopic: net-debug
tags: [tls, https, nginx, troubleshooting]
posts: [go-loi-mang-dig-curl-ss-openssl]
related: [nginx-caddy-https-lets-encrypt, dns-resolution-debug-dig-hosts-ttl]
quiz:
  question: "Chrome opens the site fine, but a Java app calling the API fails with `PKIX path building failed`. Most common cause?"
  options:
    - "The certificate expired yesterday"
    - "Nginx sends only the leaf certificate (`cert.pem`), not the intermediate chain"
    - "Java does not support Let's Encrypt certificates"
    - "A firewall blocks port 443 for Java clients"
  answer: 1
  why: "Browsers often fetch a missing intermediate themselves; Java and curl do not. `ssl_certificate` must point to `fullchain.pem`. An expired certificate would fail in Chrome too."
  wrong:
    - "An expired certificate would fail in Chrome too, and here Chrome opens the site fine."
    - "Current JDKs already trust the Let's Encrypt root in their truststore."
    - "A blocked port gives a timeout or connection refused. `PKIX` means it connected and received a certificate."
---

## Short answer

Three common errors: the certificate expired, the server doesn't send the intermediate chain, or the name isn't in the SAN (the list of names the certificate covers).

| Symptom | Cause | Fix |
| --- | --- | --- |
| `certificate has expired` | auto-renewal broke | fix renewal, reload Nginx |
| Chrome OK, Java/curl fail | missing intermediate | use `fullchain.pem` |
| `no alternative certificate subject name matches` | name missing from SAN | reissue with that name |

**3 points to say:**

1. Check with `openssl s_client` and `-servername`.
2. Browsers hide a missing chain.
3. Alert 14 days before expiry.

## 1. Checking the certificate with `openssl s_client`

The file on disk can be right while the server sends something else, so ask from the outside:

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null \
  | openssl x509 -noout -subject -issuer -dates -ext subjectAltName   # notAfter=Mar 1 2027 GMT
openssl s_client -connect api.example.com:443 -servername api.example.com -showcerts </dev/null
# count the BEGIN CERTIFICATE blocks; the end says "Verify return code: 0 (ok)"
```

The first command shows the dates and the names in the SAN. The second shows the chain: a single `BEGIN CERTIFICATE` block means the server is sending only the leaf.

Keep `-servername` (SNI). Without it, a server hosting several sites may return another site's certificate.

## 2. Missing intermediate chain: Java says `PKIX path building failed`

The leaf is signed by an intermediate CA, and the server has to send that CA's certificate along with it. When it's missing, Chrome finds or downloads it, so you never see a problem. Java stops there, and so does curl, with `unable to get local issuer certificate`.

In Nginx, point `ssl_certificate` at `/etc/letsencrypt/live/<name>/fullchain.pem` in place of `cert.pem`, then reload.

## 3. Client-side causes: wrong clock or missing CA

Look at the client's clock: if its date is off, a valid certificate reads as "expired" or "not yet valid". If the certificate comes from your company's internal CA, Java doesn't know that CA yet, so add it to the truststore with `keytool -importcert`.

## Follow-up questions

- **Does a wildcard cover `a.b.example.com`?** No. `*.example.com` covers one level only, and not the bare `example.com`.
- **Renewed, but clients still get the old one?** Nginx wasn't reloaded, or a load balancer/CDN in front holds another copy. Compare `notAfter` in the file with what the server returns.
- **Trap:** Add `-k` or trust-all to get the app running and anyone in the middle can pose as the server, while the chain is still missing.
