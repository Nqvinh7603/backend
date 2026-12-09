# @CacheEvict được gọi qua this, nên không gì bị evict

`changeRole` và `removeMember` gọi `evictPermissions(userId)` ngay trong cùng class. Đó là lời gọi Java thường trên `this`, không đi qua proxy của Spring, nên advice của `@CacheEvict` không bao giờ chạy. 10:00 admin xoá Bob khỏi org; quyền của Bob trong cache vẫn còn và Bob tiếp tục tạo, xoá project. Không có TTL, entry sống tới khi pod restart hoặc Caffeine đẩy nó ra vì đầy.

Sửa: evict qua proxy, và chỉ sau commit. Publish event (`MemberRoleChanged`) rồi evict trong `@TransactionalEventListener(phase = AFTER_COMMIT)` ở bean khác, hoặc gọi `cacheManager.getCache("permissions").evict(key)` trong `TransactionSynchronization.afterCommit`. Evict trước commit có race riêng: một lần kiểm quyền chen giữa lúc evict và lúc commit sẽ nạp lại role cũ vào cache.
