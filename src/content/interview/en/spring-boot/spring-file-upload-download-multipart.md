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
  why: "A client name can contain `../` to write outside the folder, and extensions can be faked. Generate the name and check magic bytes; `MultipartFile` does not sanitize the name."
  wrong:
    - "The name still contains `../`, so the file is written outside the upload folder. A `.png` extension does not prove it is an image either."
    - "`getOriginalFilename()` returns exactly what the client sent, `../` included. Spring does not sanitize it."
    - "A size limit only protects the disk from filling up. A small file can still be written to a dangerous path."
---

## Short answer

Uploads take a `MultipartFile` with a size limit; downloads return a `Resource` with `Content-Disposition: attachment`. The server names the file, checks its real content and always streams.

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

## 1. Path traversal from a file named `../../etc/cron.d/job.png`

`getOriginalFilename()` returns exactly what the client sent, `../` included. Join that to your upload folder and the file can be written outside it. Store files under a UUID the server generates, and keep the original name only in the DB for display.

The `.png` extension and the `Content-Type` header also come from the client. To know whether the file really is an image, read its magic bytes, the first few bytes of the file, and compare them with the types you allow.

## 2. Checking magic bytes before saving a `MultipartFile`

```java
@PostMapping(value = "/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
ResponseEntity<FileResponse> upload(@RequestParam("file") MultipartFile file) throws IOException {
    String type = detector.detect(file.getInputStream());     // magic bytes
    if (!ALLOWED_TYPES.contains(type)) throw new BadRequestException("UNSUPPORTED_TYPE");
    try (InputStream in = file.getInputStream()) { return created(storage.save(in, type)); }
}
```

The file moves through an `InputStream`. Calling `file.getBytes()` would load all of it into the heap, and a few uploads at once can run you out of memory. A file over the limit gets a 413.

## 3. Uploading several hundred MB with a presigned URL

A file that goes through the app ties up a thread for the whole upload. For large files, let the client ask for a presigned URL (a temporary link) and send the file straight to S3 or MinIO. The app is told when it is done and checks the content then, before anyone else can download it.

## Follow-up questions

- **What are the default limits?** `max-file-size` 1 MB, `max-request-size` 10 MB; Nginx has its own.
- **Do downloads need authorization?** Yes. Guessable ids without an owner check are an IDOR hole.
- **Trap:** If you only check for `.jpg`, anyone gets through by renaming an HTML file or a script before sending it.
