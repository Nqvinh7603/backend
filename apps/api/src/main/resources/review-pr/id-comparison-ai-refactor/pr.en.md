Refactors `CommentService`: the comment lookup and the author check were duplicated in `edit` and `delete`; they now live in two private helpers. Also adds a 15-minute edit window.

**Changes**
- `CurrentUser` record (id + role), resolved once from `Authentication`, replaces the `Long currentUserId` / `boolean moderator` parameters.
- `findComment` and `requireAuthor` helpers shared by `edit` and `delete`.
- Comments can be edited for 15 minutes after posting; `edited_at` is stored (column added in V57).
- Moderators can still delete any comment.

**Testing**
- The existing `CommentServiceTest` passes after updating the call sites: author 1 edits their comment, user 2 gets 403, a moderator deletes.
- New test: editing after 16 minutes throws `CommentLockedException`.
