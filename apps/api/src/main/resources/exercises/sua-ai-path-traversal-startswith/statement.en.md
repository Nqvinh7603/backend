The download API may only serve files inside the base folder. The first stdin line is the base folder: an absolute Unix path, already normalised, with no trailing `/` (for example `/srv/app/uploads`). Each following line is a path sent by a user (no spaces, length ≤ 200), at most 1000 lines.

Join the path onto the base folder and normalise it lexically (drop `.`, resolve `..`, no file system access). A path starting with `/` is absolute and replaces the base. If the result is the base itself or inside it, print `ALLOW <normalised path>`; otherwise print `DENY`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
