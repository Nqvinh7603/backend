# Trả entity User thẳng ra JSON

`search` trả `List<User>`. Jackson serialize mọi getter, nên mỗi dòng kết quả có `passwordHash` và `passwordResetToken`. Hash bị lộ thì bị bẻ offline; reset token còn hạn thì chiếm được tài khoản ngay, không cần bẻ gì. Màn admin chỉ cần năm cột, và route `get` bên cạnh đã dùng `AdminUserResponse`.

Trả entity còn gắn API với schema: thêm cột nhạy cảm sau này là tự lộ ra API, association lazy thì ném `LazyInitializationException` hoặc bắn thêm query lúc serialize.

Sửa: trả DTO (`AdminUserResponse`) hoặc projection chỉ chọn cột cần, map trong service khi transaction còn mở.
