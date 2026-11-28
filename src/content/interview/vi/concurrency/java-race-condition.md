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

**Race condition** là khi **kết quả phụ thuộc vào thứ tự xen kẽ** của các thread truy cập dữ liệu dùng chung mà ít nhất một thread ghi. **`count++` là ba bước đọc–cộng–ghi**, nên hai thread có thể cùng đọc 5 và cùng ghi 6. Sửa bằng `synchronized`/lock, **`AtomicInteger.incrementAndGet()` / `LongAdder`**, hoặc tránh chia sẻ trạng thái.

## 1. Hai dạng race hay gặp?

- **Read-modify-write** (đọc–sửa–ghi): `count++`, `map.put(k, map.get(k) + 1)`.
- **Check-then-act** (kiểm tra rồi làm): hành động dựa trên kết quả kiểm tra đã cũ.

## 2. Ghép hai thao tác Atomic có an toàn không?

Không. Từng bước nguyên tử không làm chuỗi bước thành nguyên tử.

```java
// Sai: hai thread cùng thấy left = 1, cùng giảm, bán quá
if (left.get() > 0) left.decrementAndGet();

// Đúng: kiểm tra và giảm trong một thao tác nguyên tử
left.getAndUpdate(v -> v > 0 ? v - 1 : v);
```

Với `Map`: `ConcurrentHashMap.merge(k, 1, Integer::sum)` hoặc `compute`.

## 3. Chạy nhiều instance thì sao?

`synchronized` **chỉ khoá trong một JVM**. 3 pod là ba lock độc lập, vẫn bán quá tồn kho. Phải đẩy tính nguyên tử xuống **chỗ dùng chung**:

- **SQL có điều kiện**: `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty > 0`, kiểm tra số dòng bị ảnh hưởng.
- **Optimistic locking** (`@Version`) hoặc `SELECT ... FOR UPDATE`.
- **Redis** `DECR`/Lua script, hoặc distributed lock (Redisson) kèm fencing token khi thật sự cần.

## 4. Chọn cách sửa nào?

| Tình huống | Cách |
|---|---|
| Một biến đếm trong một JVM | `AtomicInteger`/`AtomicLong` |
| Counter tranh chấp cao | `LongAdder` (chia ra nhiều ô) |
| Nhiều biến theo một bất biến | `synchronized`/`ReentrantLock` |
| Map dùng chung | `ConcurrentHashMap.merge`/`compute` |
| Nhiều instance | ràng buộc ở DB hoặc Redis |

## Tóm tắt

- Race = kết quả phụ thuộc thứ tự xen kẽ.
- `count++` không nguyên tử.
- Check-then-act qua hai lời gọi vẫn race, kể cả với Atomic.
- Nhiều instance: nguyên tử ở DB (điều kiện trong `UPDATE`, unique constraint).

## Câu hỏi nối tiếp

- **Tái hiện race trong test thế nào?** Nhiều thread cùng xuất phát bằng `CountDownLatch`, lặp nhiều lần; hoặc dùng jcstress.
- **Vì sao ưu tiên ràng buộc ở database?** Đúng bất kể số instance.
- **Bẫy:** "Dùng class Atomic là hết race condition." Check-then-act qua hai lời gọi vẫn là race.
