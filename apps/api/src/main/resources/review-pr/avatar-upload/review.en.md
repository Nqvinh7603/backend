**Request changes**: the upload stores files under a name and type the client decides, so it can write outside the avatar directory and serve HTML from our main domain.

**Blocking**
- `AvatarService.java:36`: `resolve(file.getOriginalFilename())` accepts `../` or an absolute path, overwriting other users' avatars or any file the process can write.
- `AvatarService.java:30`: only the client-declared `getContentType()` is checked; `x.html` declared as `image/png` is stored with its extension and served as `text/html` (stored XSS).

**Should fix**
- `application.yml:9` and `AvatarService.java:37`: a 50MB limit plus `getBytes()` puts whole files on the heap; a few dozen concurrent uploads mean OOM.

**What's good**
- The user id comes from the session (`/api/me/avatar`), not from the request, so there is no IDOR.

**Tests to add**
- Upload with `filename="../7/avatar.png"` and `filename="/tmp/x.png"`: the file must land in the user's own directory under a server-generated name.
- Upload an HTML file declared as `image/png`: expect 400.
