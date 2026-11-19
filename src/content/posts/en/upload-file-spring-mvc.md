---
title: "File upload in Spring MVC: receive, check, store and serve files safely"
description: "multipart/form-data and MultipartFile, size limits, where to store files (disk, database, object storage), five bugs in the common way of saving uploads, a FileStorageService that checks magic bytes and blocks path traversal, and serving files without opening an XSS hole."
date: 2026-11-18
area: spring
level: mid
kind: practice
series: backend-fundamentals
tags: [spring-mvc, file-upload, multipart, path-traversal, object-storage]
---

> **Spring MVC end to end** series: [1. Maven and project layout](/en/posts/maven-va-cau-truc-du-an-spring-boot) · [2. DispatcherServlet and views](/en/posts/spring-mvc-dispatcherservlet-va-view) · [3. Forms and validation](/en/posts/form-binding-va-validation-spring-mvc) · [4. Form login with Spring Security](/en/posts/spring-security-form-login) · [5. Sessions and remember-me](/en/posts/spring-session-va-remember-me) · **6. File upload** · [7. Cart and checkout](/en/posts/gio-hang-va-dat-hang-spring) · [8. Pagination and dynamic filters](/en/posts/phan-trang-va-loc-dong-jpa-specification)

Uploading an avatar or a product photo looks small, but it's the place where strangers get to write arbitrary bytes onto your server. This post covers how an upload request is sent and received, where to store files, and a storage service that trusts nothing the client sends. The form holding the upload input is in [part 3](/en/posts/form-binding-va-validation-spring-mvc).

:::summary
- An upload form needs `method="post"` and `enctype="multipart/form-data"`; the controller receives a `MultipartFile`. Spring Boot configures the resolver for you.
- By default each file may be at most **1MB** and the whole request **10MB**. Beyond that Spring throws `MaxUploadSizeExceededException`; catch it and show a clear error page.
- Don't save into `servletContext.getRealPath(...)`: in a jar it's a temp directory, and every redeploy wipes the files.
- Don't trust the client's filename or `Content-Type`: generate the name (UUID), detect the type from **magic bytes**, normalise the path and check it stays inside the root directory.
- Write files as a stream, never `getBytes()` the whole file into memory.
- With several instances or backup needs, use **object storage** (S3, MinIO); the database only stores the file's key.

**Picture it:** an upload is a parcel from an unknown sender: you don't label it with what the sender claims, you open it to see what's inside, you give it your own warehouse code, and you put it on your own shelf.
:::

**At a glance:**

```mermaid
flowchart TD
  A["Form multipart/form-data"] --> B["MultipartFile"]
  B --> C{"Over 1MB or 10MB?"}
  C -->|"Yes"| D["Catch MaxUploadSizeExceededException"]
  C -->|"No"| E["Check magic bytes"]
  E --> F["Generate UUID name"]
  F --> G["Path stays inside root"]
  G --> H["Write as a stream"]
  H --> I["Object storage, DB keeps key"]
  I -.->|"Rollback"| J["Clean orphan files"]
```

::::sheet
### The upload request and MultipartFile
The form needs `method="post"` and `enctype="multipart/form-data"`: the body is split into parts separated by a **boundary**. The controller receives a **MultipartFile**.

| Method | Trustworthy? |
| --- | --- |
| `getOriginalFilename()` | No: could be `../../evil.jsp` |
| `getContentType()` | No: the client declares it |
| `getSize()`, `getInputStream()` | Yes, the real data |

### Size limits
By default each file is capped at **1MB**, the whole request at **10MB**. Over the limit, Spring throws **MaxUploadSizeExceededException** before the controller runs.

```java
@ExceptionHandler({InvalidFileException.class,
    MaxUploadSizeExceededException.class})
@ResponseStatus(HttpStatus.BAD_REQUEST)
String badFile(Model m, Exception e) {
  m.addAttribute("error", e.getMessage());
  return "error/page";
}
```

### Where to store files
The DB stores only the file's **key**. With several instances local disk doesn't work; **object storage** is the default.

| Storage | Fits |
| --- | --- |
| Local disk | Demos, a single server |
| BLOB in the DB | Small files needing tight constraints |
| Object storage (S3, MinIO) | Most real systems |

### Storing files safely
Trust nothing the client sends. Detect the type from **magic bytes** (PNG starts `89 50 4E 47`), generate the name yourself, check the path stays inside the root.

```mermaid
flowchart TD
  A["MultipartFile"] --> B["Read first 12 bytes: PNG, JPEG, WebP?"]
  B --> C["Key = avatar/uuid.png"]
  C --> D["resolve + normalize, check startsWith(root)"]
  D --> E["Files.copy via stream"]
  E --> F["Return key to store in DB"]
```

### Serving files and cleaning up
Public images go through a resource handler or CDN; private files through a controller that **checks permissions**. File writes and DB writes share no transaction.

- Always send `X-Content-Type-Options: nosniff`
- SVG, HTML with scripts: block, or serve from a separate domain
- Rollback: an `afterCompletion` callback deletes the new file
- A scheduled job removes files nothing points to

### Remember
- Without `enctype`, the browser sends only the file name.
- `getRealPath` under a jar is a temp dir; redeploys lose files.
- Use `getInputStream()`, not `getBytes()`, to avoid loading the file into RAM.
- `Map.of(...).get(null)` throws NPE: check for `null` first.
### Interview points
- How do you know it's really an image? → Check magic bytes, not the extension.
- Three instances, where do images go? → Object storage, the DB keeps the key.
- How can uploads cause XSS? → SVG or HTML opened on your domain runs scripts.
### Common mistakes
- Joining `getOriginalFilename()` into a path: traversal overwrites other files.
- Trusting `Content-Type`: HTML renamed `.png` becomes stored XSS.
- No limit at Nginx: Tomcat may reset oversized requests.
::::

## 1. What an upload request looks like

**Key idea:** a normal form sends `name=value&...` and can't carry binary bytes. `multipart/form-data` splits the body into parts, each with its own headers (field name, filename, type), separated by a `boundary` string.

```http
POST /admin/users/5 HTTP/1.1
Content-Type: multipart/form-data; boundary=----X7a

------X7a
Content-Disposition: form-data; name="fullName"

Alice
------X7a
Content-Disposition: form-data; name="avatar"; filename="cat.png"
Content-Type: image/png

<file bytes>
------X7a--
```

On the form you only add `enctype`. Forget it and the browser sends just the file **name** as a string; the controller gets an empty `MultipartFile` or an error.

```html
<form th:action="@{/admin/users/{id}(id=${user.id})}" th:object="${form}"
      method="post" enctype="multipart/form-data">
  <input th:field="*{fullName}">
  <input type="file" name="avatar" accept="image/png,image/jpeg,image/webp">
  <button>Save</button>
</form>
```

Spring Boot registers a `StandardServletMultipartResolver`, which uses the servlet container's (Tomcat's) built-in multipart parser. The `DispatcherServlet` parses the body before calling the controller, so inside the controller the file already sits on a temp disk location, and the text inputs still bind to the form DTO as usual.

| `MultipartFile` | Returns | Can you trust it? |
| --- | --- | --- |
| `getOriginalFilename()` | the client-side filename | **no**: it can be `../../evil.jsp` |
| `getContentType()` | the `Content-Type` the client declared | **no**: anyone can write `image/png` |
| `getSize()`, `isEmpty()` | the actual size received | yes |
| `getInputStream()` | a stream over the content | yes, this is the real data |
| `getBytes()` | the whole file in one array | correct, but costs as much RAM as the file |
| `transferTo(Path)` | copies to another path | yes, but you must choose the path |

::::deep[Multiple files and image preview in the browser]
Several files in one input: add `multiple`, and the controller takes a `List<MultipartFile>`.

```html
<input type="file" name="files" multiple accept="image/*">
```

```java
@PostMapping("/products/{id}/images")
String upload(@PathVariable Long id, @RequestParam("files") List<MultipartFile> files) {
    if (files.size() > 8) throw new InvalidFileException("at most 8 images");
    List<String> keys = files.stream().filter(f -> !f.isEmpty())
                             .map(f -> storage.store(f, "product")).toList();
    productService.addImages(id, keys);
    return "redirect:/admin/products/" + id;
}
```

I tried two files of 1MB and 1.5MB: the controller got both, `got 2 sizes=[1000000, 1500000]`. Tomcat also limits the number of parts in one multipart request: Spring Boot 3.5 exposes `server.tomcat.max-part-count`, default 50 (text fields and files together).

Previewing an image before sending needs no server: `URL.createObjectURL(file)` creates a temporary URL pointing at the file inside the browser.

```js
input.addEventListener('change', () => {
  const f = input.files[0];
  if (f) preview.src = URL.createObjectURL(f);   // call URL.revokeObjectURL when done
});
```

Checking type and size in JavaScript only reports errors early; the server checks everything again.
::::

## 2. Size limits

**Key idea:** set the limits in `application.properties` and catch `MaxUploadSizeExceededException` in a `@ControllerAdvice`. Without limits, one multi-gigabyte request fills the temp disk.

```properties
spring.servlet.multipart.max-file-size=2MB       # per file, default 1MB
spring.servlet.multipart.max-request-size=10MB   # whole request, default 10MB
```

```java
@ExceptionHandler({InvalidFileException.class, MaxUploadSizeExceededException.class})
@ResponseStatus(HttpStatus.BAD_REQUEST)
String badFile(Model m, Exception e) {
    m.addAttribute("error", "Invalid file: " + e.getMessage());
    return "error/page";
}
```

I ran the real app (embedded Tomcat, random port) with these limits: a 3MB file and an 11.4MB request of six 1.9MB files both got **400** with the error page from this handler. Without the handler the user sees the default 500 page.

:::pitfall[An oversized request may get its connection cut instead of an error page]{level=senior}
When it rejects a multipart request halfway, Tomcat only reads and discards up to `server.tomcat.max-swallow-size` (default 2MB) of the remaining body. If more is left, Tomcat closes the connection, and a browser still uploading may report "connection reset" instead of showing the 400 page. In my experiment the client still read the 400, but don't count on it.

Reject early at the reverse proxy (Nginx's `client_max_body_size`, see the [reverse proxy post](/en/posts/reverse-proxy-nginx-routing)) and check `file.size` in JavaScript before sending.
:::

## 3. Where to store files

**Key idea:** local disk is simplest but only fits a single server; the database is handy for transactions but bloats the DB; object storage is the default once you have several instances. Whatever you pick, the database only stores the file's **key**.

| | Local disk | BLOB column in the DB | Object storage (S3, MinIO) |
| --- | --- | --- | --- |
| Setup | nothing | nothing | one more service |
| Several instances | no: files live on one machine (unless a shared volume) | yes | yes |
| Same transaction as the data | no | **yes** | no |
| Backup, replicas | separate backup | bigger DB backups, slower replicas | built in, with versioning |
| Serving to users | through the app or Nginx | always through the app, holding a DB connection | CDN or presigned URL, bypassing the app |
| Good for | demos, one server, network volume | small files that need strict consistency | most real systems |

The course says the database "holds up to about 4GB, for free". True, MySQL's `LONGBLOB` holds up to 4GB, but the cost is elsewhere: slower backups and restores, replicas copying every image byte, the buffer pool crowded by images instead of hot data, and a DB connection held for every image view.

:::tradeoff[Upload through the app or with a presigned URL straight to object storage]{level=senior}
- **Through the app**: the browser sends the file to Spring, Spring pushes it to S3. Easy to inspect the content (you have the bytes), one place holds the access rules. But the app pays the bandwidth and a thread for the whole upload.
- **Presigned URL**: the app signs a URL valid for a few minutes for exactly one key; the browser `PUT`s straight to S3, then tells the app the key. The app stays light and big files never touch it. But the content isn't checked on arrival, so you need a scan step afterwards (bucket event, magic-byte job, virus scan) and you only publish the file once it passes.
- Avatars of a few hundred KB: through the app is fine. Videos, large documents: presigned URLs.
:::

## 4. Five bugs in the common way of saving uploads

**Key idea:** the course's way of saving files works in the IDE, but has five bugs that show up on deployment or when someone tries to break it.

The course's approach, condensed: take `servletContext.getRealPath("/resources/images")`, create a subfolder, name the file `System.currentTimeMillis() + "-" + file.getOriginalFilename()`, call `file.getBytes()` and write it through a manually opened and closed `BufferedOutputStream`.

:::pitfall[getRealPath is not a place for long-lived files]{level=mid}
`getRealPath` returns the running web app's directory. With `java -jar`, Spring Boot points it at a temp directory (or returns `null`), so every redeploy loses the old images. In a war on Tomcat, a redeploy also deletes the old directory. The upload directory must live **outside** the application and be configurable, e.g. `app.upload.dir=/var/lib/shop/uploads`, like any other config ([Twelve-factor app](/en/posts/twelve-factor-app)).
:::

:::pitfall[Putting getOriginalFilename into the path is path traversal]{level=mid}
The client chooses the filename. Send `filename="../../../WEB-INF/views/index.jsp"` and the joined path points out of the image folder and **overwrites** another file. Even without `..`, names can contain odd characters, collide, or leak information (the user's real name).

The server generates the name (UUID) and chooses the extension from the content. If you want to show the original name, store it in its own column, sanitised, and never use it as a path.
:::

:::pitfall[getBytes() loads the whole file into memory]{level=mid}
`getBytes()` allocates an array the size of the file on the heap. Ten people uploading 100MB files means 1GB of heap just for temporary arrays, an easy route to `OutOfMemoryError`. Use `getInputStream()` with `Files.copy(in, target)`, or `transferTo(path)`: data moves in small chunks.

Also close streams with try-with-resources. Code that opens a `BufferedOutputStream` and calls `close()` at the end leaks a file handle when `write` throws halfway.
:::

:::pitfall[Trusting the Content-Type the browser sends]{level=mid}
`getContentType()` is just a header the client declares. An HTML file containing `<script>` renamed to `.png` still arrives as `Content-Type: image/png`. If the server saves it with an `.html` extension (from the original name) or serves it with the declared type, the browser may run that script on your domain: **stored XSS**.

Detect the type from the first few bytes (magic bytes): PNG starts with `89 50 4E 47`, JPEG with `FF D8 FF`, WebP with `RIFF....WEBP`. Accept only types on the allowlist. The test `uploadRejectsHtmlDisguisedAsPng` sends exactly such a file and gets 400.
:::

The fifth bug is letting uploads live without any limit: no size limit, no type limit, no file-count limit (section 2).

## 5. A safe FileStorageService

**Key idea:** the service takes a `MultipartFile` and a subfolder name, checks the content by magic bytes, names the file with a UUID, checks the final path stays inside the root, writes with a stream, and returns a relative key to store in the database.

The steps of `store(file, "avatar")`:

1. Reject an empty file or a folder name that isn't `[a-z]+`.
2. Read the first 12 bytes and detect the type; reject anything that isn't PNG, JPEG or WebP.
3. Key = `avatar/<uuid>.png`, with the extension chosen by the server from the detected type.
4. `root.resolve(key).normalize()`, then check `startsWith(root)`.
5. Open a fresh stream and `Files.copy` to the target. Return the key.

The test `uploadStoresUnderRandomNameAndServesIt` sends a real PNG named `../../evil.png`: the key stored in the database matches `avatar/[0-9a-f-]{36}\.png`, and `GET /files/<key>` returns exactly those bytes.

::::deep[Solution: the full FileStorageService]
```java
@ConfigurationProperties("app.upload")
public record StorageProperties(Path dir) {}

@Service
public class FileStorageService {
    private static final Map<String, String> ALLOWED =
            Map.of("image/png", ".png", "image/jpeg", ".jpg", "image/webp", ".webp");
    private final Path root;

    public FileStorageService(StorageProperties props) throws IOException {
        this.root = props.dir().toAbsolutePath().normalize();
        Files.createDirectories(root);
    }

    public String store(MultipartFile file, String folder) {
        if (file.isEmpty()) throw new InvalidFileException("empty file");
        if (!folder.matches("[a-z]+")) throw new InvalidFileException("bad folder");
        String ext;
        try (InputStream in = file.getInputStream()) {
            String type = sniff(in.readNBytes(12));
            ext = type == null ? null : ALLOWED.get(type);   // Map.of(...).get(null) throws NPE
        } catch (IOException e) { throw new UncheckedIOException(e); }
        if (ext == null) throw new InvalidFileException("only png, jpeg, webp");

        String key = folder + "/" + UUID.randomUUID() + ext;
        Path target = root.resolve(key).normalize();
        if (!target.startsWith(root)) throw new InvalidFileException("path traversal");
        try {
            Files.createDirectories(target.getParent());
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) { throw new UncheckedIOException(e); }
        return key;
    }

    public Path resolve(String key) {
        Path p = root.resolve(key).normalize();
        if (!p.startsWith(root)) throw new InvalidFileException("path traversal");
        return p;
    }

    static String sniff(byte[] h) {
        if (h.length >= 8 && (h[0] & 0xFF) == 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G') return "image/png";
        if (h.length >= 3 && (h[0] & 0xFF) == 0xFF && (h[1] & 0xFF) == 0xD8 && (h[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (h.length >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P') return "image/webp";
        return null;
    }
}
```

`application.properties`: `app.upload.dir=${java.io.tmpdir}/shop-uploads` in the lab; production points to durable storage. `getInputStream()` is called twice: with `StandardServletMultipartResolver` each call opens a new stream over the temp file, so reading the header doesn't eat the start of the file.
::::

:::pitfall[Map.of(...).get(null) throws NullPointerException]{level=mid}
The first version of the service read `ext = ALLOWED.get(sniff(bytes))`. For an unrecognised file `sniff` returns `null`, and `Map.of(...)` (Java 9+ immutable map) **throws NPE** on a `null` key, unlike `HashMap`, which returns `null`. Result: an HTML file posing as PNG got a 500 page instead of a 400. The test `uploadRejectsHtmlDisguisedAsPng` caught it on the first run.

Lesson: check for `null` before looking up an immutable collection (`Map.of`, `Set.of`, `List.of` all reject `null`), and always test the rejection path, not only the happy one.
:::

What a senior would add: cap the image's pixel dimensions (a 2MB PNG can expand to a 30,000×30,000 image when decoded, a decompression bomb); re-encode the image with an imaging library to drop metadata (GPS location in EXIF) and any stray bytes appended after the image; put a `FileStorage` interface in front with `LocalFileStorage` and `S3FileStorage` implementations chosen by profile.

## 6. Serving files to viewers

**Key idea:** serve public images through a resource handler (or Nginx, a CDN); serve private files through a controller that checks permissions. Both must send the right `Content-Type` and `X-Content-Type-Options: nosniff`.

The lab registers a resource handler, without `@EnableWebMvc` so Spring Boot's MVC configuration stays intact ([part 2](/en/posts/spring-mvc-dispatcherservlet-va-view)):

```java
@Override
public void addResourceHandlers(ResourceHandlerRegistry registry) {
    registry.addResourceHandler("/files/**")
            .addResourceLocations(props.dir().toAbsolutePath().toUri().toString());
}
```

Since the server picks the extension from the content, the `Content-Type` derived from it is correct. Spring Security sends `nosniff` by default, so the browser won't "guess" an image into HTML.

:::pitfall[Accepting SVG or HTML uploads and serving them from your own domain]{level=senior}
SVG is XML and can contain `<script>`. Open `https://shop.example/files/x.svg` directly and the script runs with your domain's cookies. HTML, XML and PDFs with JavaScript are similar.

Defend with at least one of: don't accept those types; serve user uploads from a **separate domain** (e.g. `usercontent.example`, with no login cookie); send `Content-Disposition: attachment` so the browser downloads instead of opening; add `Content-Security-Policy: sandbox` to the file-serving path.
:::

::::deep[Serving private files through a controller]
Files like invoices or ID documents must not sit behind a public, guessable URL. A controller checks permissions, then streams:

```java
@GetMapping("/orders/{id}/invoice")
ResponseEntity<Resource> invoice(@PathVariable Long id, @AuthenticationPrincipal ShopUserDetails me) {
    Invoice inv = invoices.findOwned(id, me.id())                 // 404 if it isn't yours
                          .orElseThrow(() -> new NotFoundException("invoice " + id));
    Path file = storage.resolve(inv.fileKey());
    return ResponseEntity.ok()
            .contentType(MediaType.APPLICATION_PDF)
            .header(HttpHeaders.CONTENT_DISPOSITION,
                    ContentDisposition.attachment().filename("invoice-" + id + ".pdf").build().toString())
            .header("X-Content-Type-Options", "nosniff")
            .body(new FileSystemResource(file));
}
```

A `FileSystemResource` is streamed out rather than read into memory, and `Range` requests are supported. With object storage, the controller can redirect to a presigned GET URL that lives a few minutes instead of streaming itself.
::::

## 7. Orphaned files when the transaction rolls back

**Key idea:** writing a file and writing the database are two systems with no shared transaction. A file written before a database rollback becomes garbage; a deleted row whose file stays is garbage too. Handle it with an after-commit callback plus a periodic cleanup job.

In the lab the controller stores the avatar before saving the user. If saving the user fails, the new file sits on disk with nothing pointing to it. Conversely, changing the avatar never deletes the old file.

```java
@Transactional
public void changeAvatar(Long userId, MultipartFile file) {
    AppUser u = users.findById(userId).orElseThrow();
    String newKey = storage.store(file, "avatar");
    String oldKey = u.getAvatar();
    u.setAvatar(newKey);
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
        @Override public void afterCompletion(int status) {
            if (status == STATUS_ROLLED_BACK) storage.delete(newKey);       // DB said no: drop new file
            else if (oldKey != null) storage.delete(oldKey);                 // committed: drop old file
        }
    });
}
```

The callback doesn't run if the process dies midway, so you still need a periodic job ([cron jobs](/en/posts/cron-job)) that lists files older than a day that no database row points to, and deletes them. This `changeAvatar` snippet was not run in the lab.

## Remember

- Can you explain why an upload form needs `multipart/form-data`, and what `MultipartFile` does and doesn't tell you?
- Can you list the five bugs of saving with `getRealPath` + original name + `getBytes()`, and the fix for each?
- Do you know when to pick local disk, a DB BLOB, or object storage with presigned URLs?
- Do you know why user uploads can cause XSS and how to block it?
- Do you know how to clean up orphaned files after a database rollback?

## Interview questions

### Junior

:::interview[What does a file upload form need that a normal form doesn't?]{level=junior}
**`method="post"` and `enctype="multipart/form-data"`; the controller takes a `MultipartFile` (or `List<MultipartFile>` for several files).**

Without `enctype` the browser sends `x-www-form-urlencoded`, which carries only the filename, not the content.
:::

:::interview[Why not use getOriginalFilename() as the filename on disk?]{level=junior}
**Because the client chose it: it can contain `../` to write outside the folder (path traversal), collide with another file, or contain odd characters.**

The server generates the name (UUID) with an extension chosen from the content. The original name, if you need to display it, goes into its own database column.
:::

### Mid

:::interview[How do you know an uploaded file really is an image?]{level=mid}
**Read the first few bytes (magic bytes) and compare them with the signatures of allowed types; don't trust the extension or the client's `Content-Type`.**

More thorough: decode the image with an imaging library, check the pixel dimensions, then write a fresh image to strip metadata and stray data.
:::

:::interview[What happens in Spring Boot when an upload exceeds the limit, and how do you handle it?]{level=mid}
**Spring throws `MaxUploadSizeExceededException` while parsing the multipart body, before the controller runs; catch it in a `@ControllerAdvice` and return a 400 with a clear message.**

The limits are `spring.servlet.multipart.max-file-size` (default 1MB) and `max-request-size` (default 10MB). A very large request may have its connection cut by Tomcat (`max-swallow-size`), so also limit it at the reverse proxy and in JavaScript.
:::

:::interview[How do getBytes() and getInputStream() differ when saving a file?]{level=mid}
**`getBytes()` loads the whole file into a heap array; `getInputStream()` lets you copy in chunks with roughly constant memory.**

Many concurrent large uploads with `getBytes()` can easily cause `OutOfMemoryError`. Use `Files.copy(in, target)` or `transferTo`, and close streams with try-with-resources.
:::

### Senior

:::interview[The app runs three instances behind a load balancer. Where should uploaded images go?]{level=senior}
**Object storage (S3, MinIO, GCS), with only the key in the database. Local disk doesn't work because each instance sees only its own files.**

Serve public images through a CDN, and private files through short-lived presigned URLs after a permission check. Large files can go up directly with a presigned PUT, followed by a scan once they arrive.
:::

:::interview[How can user-uploaded files cause XSS, and how do you stop it?]{level=senior}
**An SVG, HTML file or anything served with the wrong `Content-Type` gets opened by the browser as a page on your domain, and its script runs with the viewer's cookies.**

Stop it with: an allowlist checked by magic bytes, extension and `Content-Type` chosen by the server, `nosniff`, `Content-Disposition: attachment` for non-images, and serving user content from a separate cookieless domain.
:::

:::interview[The file was saved but the database transaction rolled back. What do you do with the file?]{level=senior}
**Register an `afterCompletion` callback: on rollback delete the new file, on commit delete the replaced old one; add a periodic job that removes files nothing points to.**

The file system and the database don't share a transaction, so the callback is best effort. The cleanup job uses an age threshold (say 24 hours) so it never deletes a file belonging to a request still in flight.
:::

## Useful phrases for interviews

- "A multipart request carries form fields and file bytes in separate parts, split by the boundary."
- "I never use the client's filename in the path; the server generates a UUID and picks the extension."
- "I check the magic bytes instead of trusting the Content-Type header."
- "We stream the upload to disk rather than calling getBytes, so memory stays flat."
- "With three instances behind a load balancer, files go to object storage and the database keeps only the key."
- "For large files the browser uploads straight to S3 with a presigned URL, and we scan them afterwards."
- "An uploaded SVG served from our own domain is a stored XSS, so user content lives on a separate domain."
- "A rollback after the write leaves an orphaned file, so we clean up after completion and with a nightly job."

---

Notes based on Hỏi Dân IT course material, rewritten and extended in my own words.
