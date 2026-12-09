Lets users upload a profile picture. Images are stored on the server's disk and served statically under `/avatars/**`.

**Changes**
- `POST /api/me/avatar` (multipart, field `file`) in `ProfileController`; the user id comes from the session.
- `AvatarService.replaceAvatar`: rejects empty files, accepts only PNG, JPEG and WebP, saves to `/var/app/avatars/<userId>/` and updates `avatar_url`.
- `WebConfig` serves the avatar directory at `/avatars/**`.
- Multipart limit raised to 50MB, since photos from recent phones are often 8–15MB.

**Testing**
- Uploading a 2MB `me.png` stores `/var/app/avatars/42/me.png`, and `GET /avatars/42/me.png` returns the image.
- Uploading a PDF returns 400 "Only PNG, JPEG or WebP images are allowed".
