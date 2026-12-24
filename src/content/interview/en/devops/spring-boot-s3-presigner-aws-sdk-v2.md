---
status: hidden
title: "How do you create presigned URLs in Spring Boot with AWS SDK v2? Why is the URL expiry cut short when signed with an IAM role?"
level: mid
access: pro
order: 1340
subtopic: aws
tags: [aws, s3, presigned-url, spring-boot, sdk-v2]
related: [aws-iam-role-for-ec2-no-access-keys, s3-direct-upload-presigned-put-flow]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "An app on ECS with a task role signs a 12-hour presigned URL, but the URL dies after about 6 hours. What is the most likely cause?"
  options:
    - "S3 caps every presigned URL at 6 hours"
    - "Bucket versioning makes URLs expire early"
    - "The S3Presigner region differs from the bucket region"
    - "The URL is signed with the role's temporary credentials, so it dies when the session expires"
  answer: 3
  why: "The signature uses temporary credentials (with a session token), so the URL stops working when the session ends, even if Expires is longer. When signing with a role, use short expiry, a few minutes."
  wrong:
    - "A SigV4 presigned URL can last up to 7 days. The shorter limit comes from the credentials that signed it."
    - "Versioning only keeps object versions; it has nothing to do with URL expiry."
    - "A wrong region makes the URL fail on the first call, not work for 6 hours and then die."
---

## Short answer

`S3Presigner` signs the URL inside your app with the IAM role's credentials, so the URL dies when those temporary credentials expire.

```mermaid
flowchart LR
  R["IAM role (temporary credentials)"] --> P["S3Presigner"]
  P --> U["URL + signature"]
  R -. "session ends" .-> X["URL dead"]
```

**3 points to say:**

1. One `S3Presigner` bean, no access keys in code.
2. The role needs `s3:PutObject` on the right prefix.
3. Real expiry = min(expiry you set, remaining role session).

## 1. The code

```java
@Bean(destroyMethod = "close")
S3Presigner s3Presigner() {
    return S3Presigner.builder().region(Region.AP_SOUTHEAST_1).build();
}

String presignPut(String key, String contentType) {
    PutObjectRequest put = PutObjectRequest.builder()
        .bucket("app-uploads").key(key).contentType(contentType).build();
    PutObjectPresignRequest req = PutObjectPresignRequest.builder()
        .signatureDuration(Duration.ofMinutes(5)).putObjectRequest(put).build();
    return presigner.presignPutObject(req).url().toString();
}

String presignGet(String key) {   // download
    GetObjectPresignRequest req = GetObjectPresignRequest.builder()
        .signatureDuration(Duration.ofMinutes(5))
        .getObjectRequest(r -> r.bucket("app-uploads").key(key)).build();
    return presigner.presignGetObject(req).url().toString();
}
```

## 2. URL expiry

- A SigV4 signature lasts at most 7 days, and only when signed with an IAM user's long-term key.
- A role gives temporary credentials (ECS, EC2 instance profile, Lambda): the URL dies when they expire, possibly before `signatureDuration`.
- If `Content-Type` was signed into the request, the client must send exactly that header.

## Follow-up questions

- **Does the presigner call S3?** No, it only computes the signature; a URL with missing permissions fails only when the client uses it.
- **What permissions are needed?** The app's role needs the matching object permission; the URL can do only what the role can do.
- **Trap:** creating a new `S3Presigner` per request, or embedding a long-term access key just to get longer-lived URLs.
