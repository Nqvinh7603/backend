# The client's filename becomes the storage path

`getOriginalFilename()` is whatever the client put in the `Content-Disposition` header; Spring does not sanitize it. Send `filename="../7/avatar.png"`: `userDir.resolve(...)` points to `/var/app/avatars/7/avatar.png` and overwrites user 7's avatar. `filename="../../../../etc/cron.d/x"` leaves the avatar directory for anywhere the process can write. An absolute name like `/opt/app/static/index.html` is worse: `Path.resolve` with an absolute path ignores `userDir` entirely. The same name also goes into `avatar_url` without encoding.

Fix: never store under the client's filename. Generate the name yourself (a UUID, or just `avatar`) with an extension derived from the verified image type, and check `target.normalize().startsWith(userDir)` as a safety net.
