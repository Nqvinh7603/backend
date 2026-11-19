---
title: "AWS S3 and CloudFront: storing files, presigned URLs from Spring Boot and a CDN in front"
description: "S3 buckets, objects, keys and consistency; storage classes and lifecycle; versioning, encryption, Block Public Access and bucket policies; presigned URLs for upload/download from Spring Boot; multipart upload; CloudFront as a CDN in front of S3 with origins, cache behaviours, invalidation and OAC."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, s3, cloudfront, cdn, presigned-url, spring-boot]
---

Every backend service ends up storing files: avatars, PDF invoices, videos. On AWS the default is S3 to store them and CloudFront to serve them. After this post you can explain how the two fit together and where Spring Boot sits in the upload flow.

:::summary
- S3 stores **objects** in **buckets**, identified by a **key**; there are no real folders, only key prefixes.
- S3 is **strongly consistent**: after a write, a read or list sees the new data immediately.
- Buckets are **private** and encrypted by default. Don't make them public.
- **Presigned URL**: Spring Boot signs a short-lived URL and the browser uploads/downloads directly with S3.
- Large files use **multipart upload**, plus a lifecycle rule that cleans up unfinished uploads.
- **CloudFront** caches files at edges near users and reads the private bucket through **OAC**.
- Trap #1: a URL signed with a role dies with the role's temporary credentials, even if you asked for 7 days.

**Picture it:** S3 is a left-luggage warehouse where every item has a ticket number (the key); a presigned URL is a ticket valid for a few minutes; CloudFront is a chain of pick-up counters near the customers.
:::

## At a glance

```mermaid
flowchart LR
  B["Browser"] -->|"1. ask for upload URL"| A["Spring Boot (IAM role)"]
  A -->|"2. presigned URL"| B
  B -->|"3. PUT file"| S["Private S3 bucket"]
  B -->|"4. GET image"| C["CloudFront edge"]
  C -->|"5. cache miss, read via OAC"| S
```

::::sheet
### Bucket, object and key
S3 stores **objects** (data + metadata) in **buckets**. Each object has a **key**; a "folder" is only a prefix of the key.

| Concept | What it is | Example |
| --- | --- | --- |
| Bucket | Container, lives in one region | `orders-prod-files` |
| Key | Full name of the object | `invoices/2026/42.pdf` |
| Object | A file, replaced as a whole | 200 KB PDF |

### Private by default
A new bucket blocks all public access and encrypts objects. Permissions come from the caller's **IAM policy** and the bucket's **bucket policy**.

- Block Public Access: always leave it on
- Apps use an IAM role, not access keys
- Outsiders: presigned URL or CloudFront
- Versioning: accidental deletes can be undone

### Presigned URLs
The server signs a short-lived URL with its own credentials. Whoever holds it can do **one operation** on **one key** until it expires.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Spring Boot
  participant S as S3
  B->>A: Ask for upload URL
  A-->>B: Signed URL, valid 5 minutes
  B->>S: PUT file straight to S3
```

### Signing a URL in Spring Boot
`S3Presigner` from the AWS SDK for Java 2.x signs in memory, with **no network call**. The server picks the key, never the client's file name.

```java
var put = PutObjectRequest.builder()
    .bucket(bucket).key(key)
    .contentType(type).build();
var signed = presigner.presignPutObject(b -> b
    .signatureDuration(Duration.ofMinutes(5))
    .putObjectRequest(put));
return signed.url().toString();
```

### CloudFront in front of S3
CloudFront keeps copies at **edges** near users. The bucket stays private; only your distribution can read it, thanks to **OAC**.

| Part | Role |
| --- | --- |
| Origin | Where the original file lives (bucket) |
| Cache behaviour | Rules per path, TTL |
| Invalidation | Drop cached copies early |

### Remember
- S3 is strongly consistent; objects are replaced whole.
- Share via presigned URLs or CloudFront, never a public bucket.
- Large files: multipart, plus a rule cleaning unfinished uploads.
### Interview points
- How to upload large files? → Presigned URL, browser sends straight to S3.
- How does CloudFront read a private bucket? → OAC plus a bucket policy per distribution.
- Updating a cached file? → Hashed file names, or an invalidation.
### Common mistakes
- Making the bucket public for convenience, exposing every file.
- Role-signed URLs expiring earlier than the duration you set.
- Forgetting bucket CORS, so the browser PUT fails.
::::

## 1. Buckets, objects, keys and consistency

**Key idea:** S3 is an object store, not a file system: you PUT and GET a whole object by key and cannot edit part of it. S3 is strongly consistent for reads, writes and lists.

- A **bucket** lives in one region and its name is unique across all of AWS. The console draws "folders" from the `/` characters in the **key**.
- A single PUT handles up to 5 GB; beyond that you need multipart (section 5).
- **Strong consistency**: once a PUT or DELETE succeeds, the next GET and LIST see the result. S3 does not lock objects: with two concurrent PUTs to one key, the later one wins.
- **Durability**: the Standard class copies data across at least 3 Availability Zones (separate data centres within a region). That is not a backup: if you delete by mistake, S3 deletes, unless **versioning** is on (it keeps every old version of a key).

## 2. Storage classes and lifecycle

**Key idea:** classes differ in storage price, retrieval price and retrieval time. Choose by how often you read, then let lifecycle rules move objects as they age.

| Class | Good for | The price |
| --- | --- | --- |
| Standard | frequently read data | highest storage price |
| Standard-IA | rarely read but needed instantly | a fee per read, 30-day minimum charge |
| Intelligent-Tiering | unpredictable access | a monitoring fee per object |
| Glacier | multi-year archives | some classes need a "restore" first, minutes to hours |

Lifecycle rules target a prefix or tag. Example: `logs/` moves to Standard-IA after 30 days and is deleted after 365.

## 3. Security: blocking public access, policies and encryption

**Key idea:** a request is allowed when the caller's IAM policy or the bucket policy allows it and no Deny blocks it. New buckets are already private and encrypted; don't break that default.

- An **IAM policy** is attached to the caller: "this role may `s3:PutObject` on `arn:aws:s3:::orders-prod-files/uploads/*`". See the [IAM post](/en/posts/aws-iam-user-role-policy).
- A **bucket policy** is attached to the bucket: grant access to another account or to CloudFront, or enforce HTTPS only.
- **Block Public Access**: switches that override any policy that would make the bucket public. On by default for new buckets.
- **Encryption at rest**: SSE-S3 by default (S3 holds the keys). SSE-KMS uses a key in KMS: decryptions are logged, but readers also need `kms:Decrypt`. Background in the [data encryption post](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).

In Spring Boot, don't put access keys in `application.yml`. Attach an IAM role to the ECS task or EC2 instance and the SDK fetches temporary credentials by itself:

```java
@Bean S3Client s3() { return S3Client.create(); }      // region + credentials from the environment
@Bean S3Presigner presigner() { return S3Presigner.create(); }
```

:::pitfall[Making the bucket public so the frontend can load images]{level=junior}
Turning off Block Public Access and adding a `"Principal": "*"` policy makes the images show up at once, but every object in the bucket, invoices and backups included, can be downloaded by anyone who has or guesses the URL. Fix: keep the bucket private. Serve public files through CloudFront + OAC; serve private files with presigned URLs after the server checks permissions.
:::

## 4. Presigned URLs: upload and download from Spring Boot

**Key idea:** the server signs a URL that carries a signature and an expiry; the client uses it to call S3 directly. The server only authorises and signs, spending no bandwidth or memory on the file.

```java
@PostMapping("/files/upload-url")
UploadUrl uploadUrl(@RequestBody UploadRequest req, @AuthenticationPrincipal Jwt jwt) {
  String key = "uploads/%s/%s".formatted(jwt.getSubject(), UUID.randomUUID());
  PutObjectRequest put = PutObjectRequest.builder()
      .bucket(bucket).key(key).contentType(req.contentType()).build();
  PresignedPutObjectRequest signed = presigner.presignPutObject(b -> b
      .signatureDuration(Duration.ofMinutes(5)).putObjectRequest(put));
  return new UploadUrl(key, signed.url().toString());
}
```

- The URL carries the **signer's** permissions: the service role needs `s3:PutObject` on that key. It is a bearer token: anyone holding it can use it, repeatedly, until it expires.
- **The server picks the key**, so a client cannot overwrite someone else's file.
- After the upload, the server calls `HeadObject` to check size and type before saving the key in the database. Other checks are the same as in [file upload with Spring MVC](/en/posts/upload-file-spring-mvc).
- A browser PUT to the S3 domain is cross-origin: the bucket needs a **CORS** configuration for the frontend's origin.

:::tradeoff[Upload through the server or with a presigned URL]{level=mid}
- **Through the server**: simple, and you validate inside the request. The price: the file travels two hops and holds a thread, memory and bandwidth; load balancers usually cap body size.
- **Presigned URL**: a light server and multi-GB uploads. The price: CORS setup, and validation happens **after** the file is already in S3.
- A few MB and low volume: through the server. Large files or high volume: presigned URLs.
:::

:::pitfall[Presigned URLs expiring early because they were signed with temporary credentials]{level=senior}
A URL signed by an IAM user lives up to 7 days. A service running under an IAM role uses temporary credentials, and the URL dies with them; AWS documents that ECS task credentials typically rotate every 1–6 hours. Symptom: a "valid for 3 days" download link in an email returns 403 after a few hours. Fix: link to your own API instead; it checks permissions and redirects to a freshly signed URL valid for a few minutes.
:::

## 5. Multipart upload for large files

**Key idea:** split the file into parts, upload them in parallel, and resend only the part that failed. AWS suggests considering it from around 100 MB.

Three steps: `CreateMultipartUpload` returns an `uploadId` → `UploadPart` for each part (5 MiB to 5 GiB, at most 10,000 parts) → `CompleteMultipartUpload` with the list of part ETags. From a server, the SDK's `S3TransferManager` does all three; from a browser, the server signs one presigned URL per part.

Parts of an upload that was never completed are still **billed** but don't show up in object listings. Always add an `AbortIncompleteMultipartUpload` lifecycle rule.

## 6. CloudFront: a CDN in front of S3

**Key idea:** CloudFront is a CDN, a network of cache servers in many locations (edges). The edge nearest the user answers from its cache; on a miss it fetches from the origin and keeps the file for the TTL.

- **Distribution**: one CloudFront configuration with a `dxxxx.cloudfront.net` domain; attach your own domain with a TLS certificate from ACM ([DNS and TLS](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls)).
- **Origin**: where the original content lives, such as an S3 bucket or the API's load balancer.
- **Cache behaviour**: rules per path pattern (`/images/*` to S3, `/api/*` to the ALB uncached), with TTLs and which headers and query strings are part of the cache key.
- **OAC** (Origin Access Control): CloudFront signs its requests to S3; the bucket policy allows only the CloudFront service with your distribution's ARN. Nobody can bypass the CDN.
- **Private content**: CloudFront signed URLs or signed cookies, which are different from S3 presigned URLs.

An edge is like a [caching reverse proxy](/en/posts/reverse-proxy-nginx-routing) replicated around the world.

::::deep[Going deeper: versioning delete markers and refreshing the cache]
:::til[Deleting an object with versioning on only adds a delete marker]{level=mid}
With versioning on, every PUT to the same key creates a new version. A DELETE without a version ID only places a **delete marker**: GET returns 404 but the data is intact, and removing the marker restores it. Consequence: storage grows silently, so add a lifecycle rule that expires old versions after N days. Once enabled, versioning can only be suspended, never turned off.
:::

:::tradeoff[Invalidation or versioned file names]{level=mid}
- **Invalidation** (`/images/*`): tells CloudFront to drop cached copies early. URLs stay the same, but it takes a while to reach every edge, heavy use is billed, and browser caches are untouched.
- **Hashed file names** (`app.3f9a1c.js`): a new file is a new URL, TTLs can be very long, and rollback means pointing back to the old name. The price: the build must generate names and update references.
- Static assets use hashed names; invalidation is for `index.html` and incidents.
:::
::::

## Exercise

**Task.** Design file storage for an app: avatars (≤ 5 MB, visible to everyone) and course videos (up to 2 GB, only for buyers). The service is Spring Boot on ECS. Describe the bucket, permissions, upload flow, viewing flow and the rules you need.

::::deep[Solution: private bucket, presigned URLs, CloudFront and OAC]
Not run on a real AWS account; this is a design and a policy written from the documentation.

1. **One private bucket**, Block Public Access on, two prefixes `avatars/` and `videos/`.
2. **Permissions**: the ECS task role has `s3:PutObject` and `s3:GetObject` on `arn:aws:s3:::app-media/*`. No access keys in configuration.
3. **Avatar upload**: the API returns a presigned PUT valid for 5 minutes, key `avatars/<userId>/<uuid>.jpg`. Afterwards the server calls `HeadObject` to check size and `Content-Type`, then stores the key.
4. **Video upload**: multipart. The server calls `CreateMultipartUpload`, signs a URL per part (say 20 parts × 100 MB), the client uploads in parallel and returns the ETags, the server calls `CompleteMultipartUpload`.
5. **Viewing**: one distribution with the bucket as origin through OAC. `/avatars/*` is cached for long; keys contain a uuid, so a new avatar is a new URL. `/videos/*` requires CloudFront signed URLs; the API checks the purchase, then signs a short-lived URL.
6. **Rules**: abort unfinished multipart uploads after 7 days; CORS allows `PUT` from the frontend's origin and exposes the `ETag` header.

Bucket policy for OAC:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "cloudfront.amazonaws.com" },
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::app-media/*",
    "Condition": { "StringEquals": {
      "AWS:SourceArn": "arn:aws:cloudfront::111122223333:distribution/E123EXAMPLE"
    } }
  }]
}
```
::::

## Remember

- Explain bucket, object and key, and why a "folder" is only a prefix.
- Know why you don't make a bucket public and the two alternatives: presigned URLs, CloudFront + OAC.
- Draw the presigned upload flow and say what the server checks before and after.
- Know when multipart is needed and why unfinished uploads must be cleaned up.

## Interview questions

:::interview[What is S3 and how is it different from a disk (EBS)?]{level=junior}
**S3 is an object store accessed over an HTTP API: you store and read a whole file by key, with practically unlimited capacity; EBS is a disk attached to one EC2 instance, with a file system and block-level writes.**

S3 suits user uploads, backups, logs and static assets, and many services can read it. A service running several instances should not keep uploads on local disk but put them in S3 ([12-factor](/en/posts/twelve-factor-app)).
:::

:::interview[Is S3 consistent? Do you see a write right after making it?]{level=junior}
**Yes. S3 is strongly consistent: after a successful PUT or DELETE, every GET and LIST sees the result.**

Before late 2020, overwrites and deletes were only eventually consistent, which is why older material still mentions it. What S3 doesn't have is locking: with two concurrent PUTs to one key, the later one wins.
:::

:::interview[How does a presigned URL work and what are the risks?]{level=mid}
**The server uses its own credentials to sign a URL containing the bucket, key, method and expiry; S3 verifies the signature and runs the request with the signer's permissions.**

Signing is a local computation, with no call to S3. Risks: the URL is a bearer token, so a leaked one works for anyone until it expires; the client may upload the wrong type or an oversized file. Mitigations: minutes-long expiry, server-chosen keys, a `HeadObject` check after upload.
:::

:::interview[Users upload 2 GB videos. How do you design it?]{level=mid}
**Don't route the file through the service: use multipart upload with a presigned URL per part, and let the browser send straight to S3.**

The server creates the upload and signs a URL per part; the client uploads in parallel and retries failed parts; the server completes with the ETag list. Add CORS, a lifecycle rule aborting unfinished uploads, and heavy processing (transcoding) done asynchronously through a queue, as in the [ECS, Lambda, SQS post](/en/posts/aws-trien-khai-spring-boot-ecs-lambda-sqs).
:::

:::interview[How do you serve files from a private bucket through CloudFront?]{level=mid}
**Use Origin Access Control: CloudFront signs its requests to S3, and the bucket policy allows only the CloudFront service on the condition that the ARN is your distribution's.**

The bucket keeps Block Public Access on, so nobody can read S3 directly to skip the CDN. For content meant for some users only, add CloudFront signed URLs or signed cookies, issued by the API after an authorisation check.
:::

:::interview[You deployed a new frontend but users still see the old one. Why, and how do you fix it?]{level=mid}
**Because CloudFront edges and browsers still hold cached copies whose TTL hasn't expired. The real fix is hashed file names; `index.html` gets a short TTL or an invalidation.**

JS and CSS are named by content hash and cached for a long time. `index.html` points at those names, so it must be fetched fresh: a short `Cache-Control`, or an invalidation of `/index.html` in the deploy step.
:::

:::interview[The S3 bill keeps growing although the number of files doesn't. What do you check?]{level=senior}
**Look for things that take space without appearing in object listings: old versions, delete markers, and parts of multipart uploads that were never completed.**

- Versioning on without a rule expiring old versions: every overwrite keeps another copy.
- Unfinished multipart uploads: add `AbortIncompleteMultipartUpload`.
- Rarely read objects still in Standard: lifecycle them to IA or Glacier, minding retrieval fees.
- Data transfer out to the internet: serve through CloudFront instead of reading S3 directly.
:::

## Useful phrases for interviews

- "Folders in S3 are just key prefixes; an object is always replaced as a whole."
- "The bucket stays private; we share files through presigned URLs or CloudFront."
- "The API returns a presigned URL and the browser uploads straight to S3."
- "A presigned URL is a bearer token, so we keep the expiry to a few minutes."
- "With multipart upload, a failed part is retried on its own."
- "A lifecycle rule aborts incomplete multipart uploads after seven days."
- "The bucket is the origin, and only our CloudFront distribution can read it through OAC."
- "We avoid invalidations by putting a content hash in file names."

---

Self-compiled notes from official documentation and hands-on practice.
