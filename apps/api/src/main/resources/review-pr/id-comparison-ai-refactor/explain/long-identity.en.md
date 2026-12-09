# `Long` ids compared with `!=`

`getAuthorId()` and `user.id()` are both `Long` objects, so `!=` compares references, not values. `Long.valueOf` caches only -128 to 127: in tests the seeded users have ids 1 and 2, both sides are the same cached object, and the check works. In production user 4812 edits their own comment: Hibernate and the principal each create their own `Long(4812)`, `!=` is true, and the author gets 403. Every user with an id of 128 or more can no longer edit or delete anything. The old code used `equals`, so the refactor introduced this.

Fix: compare values with `Objects.equals(comment.getAuthorId(), user.id())`, or use a primitive `long` in `CurrentUser`. Add a test with an id above 127, such as 1000.
