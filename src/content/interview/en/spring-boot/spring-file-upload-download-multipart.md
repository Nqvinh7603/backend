---
title: "How do you handle file upload and download in Spring Boot safely, including large files?"
level: mid
access: pro
order: 370
subtopic: web-mvc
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
---

## Short answer

Upload takes a size-limited **`MultipartFile`**; download returns a **`Resource`** with **`Content-Disposition: attachment`**. The hard part is safety: **generate the file name yourself**, **check the real content**, **stream**; for large files use a **presigned URL** to object storage.

```mermaid
flowchart TD
  U["Upload MultipartFile"] -->|"over max-file-size"| X["Return 413"]
  U --> K["Check magic bytes<br/>type whitelist"]
  K --> N["Generate own file name"]
  N --> S["Save to storage"]
  S -->|"download, always stream"| D["Resource + Content-Disposition"]
```

**3 points to say:**

1. Upload: **`MultipartFile`**, limits via `max-file-size` / `max-request-size`, oversize returns **413**.
2. **Generate the file name** (never use the client's name as a path), check **magic bytes** rather than the extension; downloads **always stream**.
3. Files of hundreds of MB: the client **uploads straight to object storage** with a **presigned URL**.

## 1. What does a minimal upload look like?

```java
@PostMapping(value = "/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
ResponseEntity<FileResponse> upload(@RequestParam("file") MultipartFile file) throws IOException {
    if (file.isEmpty()) throw new BadRequestException("EMPTY_FILE");
    String type = detector.detect(file.getInputStream());   // magic bytes, not the Content-Type
    if (!ALLOWED_TYPES.contains(type)) throw new BadRequestException("UNSUPPORTED_TYPE");
    try (InputStream in = file.getInputStream()) {        // stream, not getBytes()
        FileResponse saved = storage.save(in, file.getSize(), type);
        return ResponseEntity.created(URI.create("/files/" + saved.id())).body(saved);
    }
}
```

Over the size limit, Spring throws `MaxUploadSizeExceededException`; catch it in the advice and return **413**.

## 2. What must you check?

- **File name**: store by a server-generated id/UUID; the original name is just metadata. Using `../../etc/passwd` directly as a path is **path traversal**.
- **File type**: read the **magic bytes** (for example with Apache Tika) and whitelist allowed types. `Content-Type` and the extension are set by the client.
- **Where to store**: object storage (S3, MinIO) or a directory outside the web root; don't put large blobs in the main DB.
- **User images and PDFs**: consider virus scanning and stripping EXIF metadata (it holds GPS coordinates).

## 3. How do you write the download?

```java
@GetMapping("/files/{id}")
ResponseEntity<Resource> download(@PathVariable UUID id) {
    StoredFile f = storage.find(id);                       // check ownership first
    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType(f.contentType()))
        .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
            .filename(f.originalName(), StandardCharsets.UTF_8).build().toString())
        .body(new InputStreamResource(f.open()));         // stream, don't load the whole file
}
```

`ContentDisposition` encodes non-ASCII names (such as Vietnamese) per RFC 5987. Add `X-Content-Type-Options: nosniff` so the browser doesn't sniff the file into HTML/JS.

## 4. What about files of several hundred MB?

Going through the app server ties up a thread and bandwidth for the whole upload. A better way:

| Step | Who does it |
|---|---|
| Request a presigned URL (time-limited, with size and type limits) | Client calls the API |
| Upload straight to S3/MinIO | Client |
| Report completion, check and process (scan, thumbnails) | API, usually via an async job |

Downloads too: return a presigned GET URL or a CDN link instead of streaming through the app.

## Follow-up questions

- **What are the default limits?** `max-file-size` 1 MB, `max-request-size` 10 MB; the reverse proxy (Nginx `client_max_body_size`) has its own limit, so change both together.
- **Does download need an authorization check?** Yes: a guessable id without an owner check is IDOR; presigned URLs should live a few minutes.
- **Uploading several files at once?** `@RequestParam("files") List<MultipartFile> files`, but cap the count.
- **Trap:** "Checking for `.jpg` is safe enough." The extension and `Content-Type` are both client-set; you must read the content.

::::deep[Multipart internals and temp files]
The servlet container writes multipart parts larger than `spring.servlet.multipart.file-size-threshold` (default 0) to a **temp directory** before the controller runs, so a `MultipartFile` is usually a file on disk, not in RAM. In Kubernetes the container needs enough ephemeral storage for that directory, or pods get evicted when many people upload at once. A request aborted midway can leave temp files behind; the container cleans up when the request ends, but monitor `/tmp` usage.
::::
