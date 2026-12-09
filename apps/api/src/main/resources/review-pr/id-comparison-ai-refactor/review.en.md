**Request changes**: the refactor swaps value comparison for reference comparison, so the author check breaks with real ids and moderators lose delete.

**Blocking**
- `CommentService.java:51`: `Long != Long` compares references; any author with an id of 128 or more gets 403 on their own comment.

**Should fix**
- `CommentService.java:40`: `user.role() != MODERATOR` is always true for a role read from the DB; moderators cannot remove abusive comments.
- `CommentService.java:47`: `findById(...).get()` turns a missing comment into a 500 instead of the previous 404.

**What's good**
- Resolving `CurrentUser` once and sharing `requireAuthor` removes real duplication; the edit window uses an injected `Clock`, so it is testable.

**Tests to add**
- Author with id 1000 edits their own comment and gets 200; a moderator whose role is built with `new String("MODERATOR")` deletes another user's comment.
- Editing a deleted comment returns 404.
