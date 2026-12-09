# `Optional.get()` turns a missing comment into a 500

The old code threw `CommentNotFoundException` (mapped to 404). The refactor calls `findById(commentId).get()`, which throws `NoSuchElementException` when the comment is gone: the client gets 500 instead of 404. This happens all the time: a user deletes a comment in one tab and edits it in another, or a mobile client retries a delete. Each one is a 500 in the logs and in the error-rate alert, and the client can no longer tell "gone" from "server broken".

Fix: `orElseThrow(() -> new CommentNotFoundException(commentId))` as before. Treat a bare `Optional.get()` as a smell; a domain exception is what maps to 404.
