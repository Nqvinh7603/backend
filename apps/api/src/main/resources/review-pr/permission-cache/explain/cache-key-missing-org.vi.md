# Cache key bỏ qua tổ chức, nên quyền bị lẫn giữa các org

`key = "#userId"` bỏ `orgId` khỏi key, nên mỗi user chỉ có một entry cho mọi tổ chức. Alice là admin ở org 7 và viewer ở org 9. Cô mở org 7 trước: entry `42` giờ chứa quyền admin của org 7. Mọi lần kiểm ở org 9 sau đó đọc cùng entry này, và `@orgAccess.can(9, 'project:delete')` trả true. Org nào được mở trước sẽ quyết định quyền của cô ở mọi org, cho tới khi entry bị evict.

Sửa: key phải gồm mọi thứ kết quả phụ thuộc vào: `key = "#userId + ':' + #orgId"` (hoặc bỏ `key` để mặc định `SimpleKey(userId, orgId)` lo). Khi đó evict cũng phải dùng đúng key đó, hoặc `allEntries`, hoặc cache dạng `orgId -> permissions` theo user. Thêm test một user ở hai org với hai role khác nhau.
