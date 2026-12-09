# The client's Content-Type is trusted

`file.getContentType()` is the part header the client chose, not something the server read from the file. An attacker uploads `x.html` containing `<script>` and declares `Content-Type: image/png`: it passes the check and is stored with its `.html` extension. `/avatars/**` serves static files and Spring derives the content type from the extension, so `GET /avatars/42/x.html` returns `text/html` from our own domain. Send that link to an admin and the script runs in the application's origin (stored XSS). An `.svg` with a script works the same way.

Fix: detect the type from the content (magic bytes, or decode with `ImageIO`), accept only real PNG/JPEG/WebP, and pick the extension from the detected type. Serve with `X-Content-Type-Options: nosniff`, ideally from a separate domain for user content.
