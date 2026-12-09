# A 50MB file is read into the heap

Tomcat has already written the upload to a temp file on disk, but `file.getBytes()` reads all of it back into one `byte[]` on the heap. With the new 50MB limit, 40 concurrent uploads (or one script posting in a loop) need 2GB of heap just for byte arrays on a JVM with a 1GB heap: an `OutOfMemoryError` takes down every other request on the service. An avatar is displayed at about 256x256; there is no reason to accept 50MB.

Fix: lower `max-file-size` to around 2–5MB for this endpoint and write the file as a stream (`file.transferTo(target)` or `Files.copy(file.getInputStream(), target)`) instead of `getBytes()`. If you need a resized copy, do it in a separate job with bounded concurrency.
