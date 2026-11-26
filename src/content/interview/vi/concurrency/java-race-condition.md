---
title: "Race condition là gì? Sửa count++ trên biến dùng chung thế nào?"
level: mid
access: pro
order: 50
tags: [race-condition, atomic, distributed-lock]
posts: [race-condition-volatile-deadlock, toan-tu-va-re-nhanh-java, mang-va-chuoi-java]
related: [synchronized-how-it-works, java-cas-atomic-classes, volatile-happens-before]
---

## Trả lời ngắn

Race condition là khi kết quả phụ thuộc vào thứ tự xen kẽ của các thread truy cập dữ liệu dùng chung mà ít nhất một thread ghi. `count++` là ba bước đọc–cộng–ghi, nên hai thread có thể cùng đọc 5 và cùng ghi 6. Sửa bằng `synchronized`/lock, hoặc `AtomicInteger.incrementAndGet()` / `LongAdder`, hoặc tránh chia sẻ trạng thái.

## Giải thích sâu

Hai dạng hay gặp:
- **Read-modify-write**: `count++`, `map.put(k, map.get(k) + 1)`.
- **Check-then-act**: kiểm tra rồi hành động dựa trên kết quả đã cũ.

```java
// Sai: hai thread cùng thấy left = 1, cùng giảm, bán quá
if (left.get() > 0) left.decrementAndGet();

// Đúng: kiểm tra và giảm trong một thao tác nguyên tử
left.getAndUpdate(v -> v > 0 ? v - 1 : v);
```

Dùng `AtomicInteger` từng thao tác vẫn sai nếu ghép hai thao tác lại: từng bước nguyên tử không làm chuỗi bước thành nguyên tử. Với `Map`, dùng `ConcurrentHashMap.merge(k, 1, Integer::sum)` hoặc `compute`.

**Nhiều instance**: `synchronized` chỉ khoá trong một JVM. App chạy 3 pod thì ba lock độc lập, vẫn bán quá tồn kho. Phải đẩy tính nguyên tử xuống chỗ dùng chung:
- Câu lệnh SQL có điều kiện: `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty > 0`, kiểm tra số dòng bị ảnh hưởng.
- Optimistic locking (`@Version`) hoặc `SELECT ... FOR UPDATE`.
- Redis `DECR`/Lua script, hoặc distributed lock (Redisson) kèm fencing token khi thật sự cần.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Làm sao tái hiện race condition trong test?" → nhiều thread cùng bắt đầu bằng `CountDownLatch`, lặp nhiều lần; hoặc dùng jcstress.
- Ý ghi điểm Senior: ưu tiên ràng buộc ở database (điều kiện trong `UPDATE`, unique constraint) vì nó đúng bất kể số instance.
- Counter tranh chấp cao: `LongAdder` nhanh hơn `AtomicLong` vì chia ra nhiều ô.
- **Hiểu lầm thường gặp:** "dùng class Atomic là hết race condition". Check-then-act qua hai lời gọi vẫn là race.
