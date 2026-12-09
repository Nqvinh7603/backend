# Coi giờ địa phương như giờ UTC

`LocalDateTime.now()` là giờ treo tường theo timezone mặc định của JVM, còn `toInstant(ZoneOffset.UTC)` coi giờ đó là UTC. Server ở Việt Nam (UTC+7) lúc 14:00 giờ địa phương, thời điểm thật là 07:00Z nhưng `now` thành 14:00Z, vượt lên tương lai 7 tiếng. Mọi phiên hết hạn trong 7 tiếng tới đều bị xoá, người dùng bị đăng xuất sớm. Chỉ JVM tình cờ chạy ở UTC mới che được lỗi; laptop hay server đặt `TZ=Asia/Ho_Chi_Minh` là lộ.

Sửa: kiểm hết hạn cần một thời điểm (instant), không cần giờ treo tường: `Instant now = clock.instant()` (inject `Clock`, hoặc `Instant.now()`). `LocalDateTime` để hiển thị cho người dùng, không dùng để so với giá trị `Instant` đã lưu.
