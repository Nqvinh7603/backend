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

Three common errors: the certificate **expired**, the server **does not send the intermediate chain** (the issuer's certificate), or the **name is not in the SAN** (the list of names the certificate covers). One `openssl s_client` command shows all three.

| Symptom | Cause | Fix |
| --- | --- | --- |
| `certificate has expired` | auto-renewal broke | fix renewal, reload Nginx |
| Chrome OK, Java/curl fail | missing intermediate | use `fullchain.pem` |
| `no alternative certificate subject name matches` | name missing from SAN | reissue with that name |

**3 points to say:**

1. Check with `openssl s_client` and `-servername`.
2. Browsers hide a missing chain; other clients do not.
3. Alert 14 days before expiry.

## 1. Which command checks the certificate?

Like checking a passport: the expiry date, the name, and the issuing office's stamp.

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null \
  | openssl x509 -noout -subject -issuer -dates   # notAfter=Mar 1 2027 GMT
openssl s_client -connect api.example.com:443 -servername api.example.com -showcerts </dev/null
# count the BEGIN CERTIFICATE blocks; the end says "Verify return code: 0 (ok)"
```

## 2. Why does Chrome work while the app fails?

- Chrome remembers and downloads a missing intermediate itself.
- Java says `PKIX path building failed`; curl says `unable to get local issuer certificate`.
- Fix: Nginx `ssl_certificate /etc/letsencrypt/live/<name>/fullchain.pem;` (not `cert.pem`).

## 3. Any other causes?

- **No `-servername`** (SNI): the server returns the default certificate of another site.
- **Wrong system clock**: "not yet valid" or "expired" on a valid certificate.
- **Internal CA**: import it into Java's truststore with `keytool -importcert`.

## Follow-up questions

- **Avoid surprise expiry?** An uptime check reads `notAfter` and alerts at 14 days left.
- **Does a wildcard cover `a.b.example.com`?** No: `*.example.com` covers one level only, and not the bare `example.com`.
- **Renewed, but clients still get the old certificate?** Nginx was not reloaded, or a load balancer/CDN in front holds another copy. Compare `notAfter` of the file on disk with what the server returns.
- **Trap:** turning off certificate checks in the app (`-k`, trust-all) to "make it work"; the chain is still broken and an eavesdropper can step in.
