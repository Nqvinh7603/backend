A download API serves thousands of requests a day and may only return files inside the base folder.

**Task**

Join the user's path onto the base folder and normalise it lexically (drop `.`, resolve `..`, no file system access). A path starting with `/` is absolute and replaces the base.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: the first line is the base folder, an absolute normalised Unix path with no trailing `/` (e.g. `/srv/app/uploads`); each next line is a path sent by a user.
- Output: if the result is the base itself or inside it, print `ALLOW <normalised path>`; otherwise print `DENY`.

**Constraints**

- At most 1000 paths, each ≤ 200 characters, with no spaces.
