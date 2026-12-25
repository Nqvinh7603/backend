---
title: "How do you handle file upload and download in Spring Boot safely, including large files?"
level: mid
access: pro
order: 370
subtopic: web-mvc
tier: extended
tags: [file-upload, multipart, security, spring-mvc]
posts: [thiet-ke-rest-api-nang-cao, thiet-ke-rest-api-spring-boot]
related: [async-job-202-accepted-rest, spring-responseentity-vs-responsestatus, owasp-top-10-spring-boot]
quiz:
  question: "A user uploads a file named `../../etc/cron.d/job.png`. What is the safe way to store it?"
  options:
    - "Keep the name but check that the extension is `.png`"
    - "Generate the name yourself (UUID) and check the content's magic bytes"
    - "Use the client name, since `MultipartFile` already sanitizes paths"
    - "Rejecting files larger than `max-file-size` is enough"
  answer: 1
  why: "A client name can contain `../` to write outside the folder, and extensions can lie. Generate the name and check magic bytes; `MultipartFile` does not sanitize the name."
  wrong:
    - "The name still contains `../`, so the file is written outside the upload folder. A `.png` extension does not prove it is an image either."
    - "`getOriginalFilename()` returns exactly what the client sent, `../` included. Spring does not sanitize it."
    - "A size limit only protects the disk from filling up. A small file can still be written to a dangerous path."
---

## Short answer

Uploads take a **`MultipartFile`** with a size limit; downloads return a **`Resource`** with **`Content-Disposition: attachment`**. The hard part is safety: **generate the file name**, **check the real content**, **stream**.

```mermaid
flowchart TD
  U["Upload MultipartFile"] -->|"over max-file-size"| X["Return 413"]
  U --> K["Check magic bytes<br/>type whitelist"]
  K --> N["Generate own file name"]
  N --> S["Save to storage"]
  S -->|"download, always stream"| D["Resource + Content-Disposition"]
```


**3 points to say:**

1. Generate file names; never use the client's.
2. Check magic bytes, not the extension.
3. Large files: upload straight to storage.

## 1. What must you check?

Like receiving a strange parcel: don't trust the label outside, open it and see what's really inside.

- **File name**: store under a server-generated UUID. Using `../../etc/cron.d/job.png` as a path writes outside the folder (path traversal).
- **File type**: read the **magic bytes** (the first few bytes of the file) and whitelist allowed types; the extension and `Content-Type` are set by the client.
- **Size**: over the limit returns **413**.

## 2. How is upload written?

```java
@PostMapping(value = "/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
ResponseEntity<FileResponse> upload(@RequestParam("file") MultipartFile file) throws IOException {
    String type = detector.detect(file.getInputStream());     // magic bytes
    if (!ALLOWED_TYPES.contains(type)) throw new BadRequestException("UNSUPPORTED_TYPE");
    try (InputStream in = file.getInputStream()) { return created(storage.save(in, type)); }
}
```

## 3. Files of several hundred MB?

Going through the app ties up a thread for the whole upload. Better: the client asks for a **presigned URL** (a temporary link) and **uploads directly to S3/MinIO**; the app only processes afterwards.

## Follow-up questions

- **Default limits?** `max-file-size` 1 MB, `max-request-size` 10 MB; Nginx has its own.
- **Do downloads need authorization?** Yes; guessable ids without an owner check is IDOR.
- **Trap:** "Checking for `.jpg` is enough." The client sets the extension; read the content.
