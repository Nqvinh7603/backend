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
  question: "An app on ECS with a task role signs a 12-hour presigned URL, but the URL stops working after about 6 hours. What is the most likely cause?"
  options:
    - "S3 caps every presigned URL at 6 hours"
    - "Bucket versioning makes URLs expire early"
    - "The S3Presigner region differs from the bucket region"
    - "The URL is signed with the role's temporary credentials, so it fails when the session expires"
  answer: 3
  why: "The signature uses temporary credentials (with a session token), so the URL stops working when the session ends, even if Expires is longer. When signing with a role, use short expiry, a few minutes."
  wrong:
    - "A SigV4 presigned URL can last up to 7 days. The shorter limit comes from the credentials that signed it."
    - "Versioning only keeps object versions; it has nothing to do with URL expiry."
    - "A wrong region makes the URL fail on the first call, not work for 6 hours and then stop."
---

## Short answer

`S3Presigner` signs the URL inside your app with the IAM role's credentials. Those are temporary, so when they expire the URL stops working too.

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

## 1. Signing presigned URLs with an `S3Presigner` bean

The `presignPut` method only computes a signature in memory and hands back a URL string, without calling S3. The SDK picks up credentials from the role of the machine or task, so there is no access key in the code.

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

Since S3 was never asked, a role without the permission still gets a normal-looking URL, and the client sees the 403 when it tries to use it. A PUT must also send the exact `Content-Type` that was signed, or the signature check fails.

## 2. URL expiry depends on the IAM role session

On ECS with a task role, a URL set to 12 hours can stop working after about 6. The URL carries the role's session token, and S3 checks the token as well as the expiry on the URL. If the token runs out first, the URL stops working, even with hours left on `signatureDuration`. EC2 instance profiles and Lambda behave the same way.

SigV4 allows up to 7 days, but reaching that takes an IAM user's long-term key, which shouldn't live in an app. It is simpler to set a few minutes and issue a new URL whenever the client needs one.

## Follow-up questions

- **Can the URL do more than the role?** No. If the role can only read `reports/`, the URLs it signs can only download from there.
- **Why share one `S3Presigner` bean?** A new one per request rebuilds the credentials lookup each time, which is wasteful, and it is easy to forget to close.
- **Trap:** Embedding a long-term access key so URLs live longer. If the key leaks, someone holds all of that user's permissions until you disable it.
