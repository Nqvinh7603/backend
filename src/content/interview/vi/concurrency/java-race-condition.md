---
title: "Race condition là gì? Sửa count++ trên biến dùng chung thế nào?"
level: junior
access: pro
order: 210
subtopic: shared-state
tags: [race-condition, atomic, distributed-lock]
posts: [race-condition-volatile-deadlock, toan-tu-va-re-nhanh-java, mang-va-chuoi-java]
related: [synchronized-how-it-works, java-cas-atomic-classes, volatile-happens-before]
quiz:
  question: "Service chạy 3 instance; mỗi instance dùng `synchronized` quanh đoạn kiểm tra tồn kho rồi trừ kho, nhưng vẫn bán quá số lượng. Sửa đúng là gì?"
  options:
    - "Thay `synchronized` bằng `ReentrantLock` với fair=true"
    - "Đổi biến tồn kho trong service sang `AtomicInteger`"
    - "Đánh dấu field tồn kho là `volatile` để mọi instance thấy"
    - "Trừ kho nguyên tử ở DB bằng `UPDATE ... WHERE stock >= qty`"
  answer: 3
  why: "Lock và Atomic chỉ có tác dụng trong một JVM, còn ba instance là ba bộ nhớ riêng. Phải để DB làm nguyên tử bằng điều kiện trong `UPDATE`, rồi kiểm số dòng bị ảnh hưởng."
---

## Trả lời ngắn

**Race condition** là khi **kết quả phụ thuộc vào thứ tự xen kẽ** của các thread cùng truy cập dữ liệu chung mà ít nhất một thread ghi. **`count++` là ba bước đọc–cộng–ghi**, nên hai thread có thể cùng đọc 5 và cùng ghi 6.

```mermaid
flowchart TD
  M["count = 5"] --> A["Thread 1 đọc 5"]
  M --> B["Thread 2 đọc 5"]
  A -->|"cộng 1, ghi"| R["count = 6<br/>mất một lần tăng"]
  B -->|"cộng 1, ghi"| R
```

**3 ý phải nói:**

1. Race = **kết quả phụ thuộc thứ tự xen kẽ**; hai dạng hay gặp: **read-modify-write** (`count++`) và **check-then-act**.
2. Trong một JVM: **`AtomicInteger`**, **`LongAdder`** khi tranh chấp cao, **`synchronized`/lock** cho nhiều biến; ghép hai lời gọi Atomic **vẫn race**.
3. **Nhiều instance**: lock trong JVM vô dụng, phải nguyên tử ở **DB** (điều kiện trong `UPDATE`, unique constraint) hoặc Redis.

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

## Câu hỏi nối tiếp

- **Tái hiện race trong test thế nào?** Nhiều thread cùng xuất phát bằng `CountDownLatch`, lặp nhiều lần; hoặc dùng jcstress.
- **Vì sao ưu tiên ràng buộc ở database?** Đúng bất kể số instance.
- **Bẫy:** "Dùng class Atomic là hết race condition." Check-then-act qua hai lời gọi vẫn là race.

::::deep[Race condition trong ứng dụng Spring Boot: ba chỗ hay gặp]
**1. Field có trạng thái trong bean singleton.** Mọi request dùng chung một instance:

```java
@Service
class ReportService {
    private List<Row> rows = new ArrayList<>();    // sai: hai request cùng ghi vào một list
    Report build(long userId) { rows.clear(); rows.addAll(load(userId)); return render(rows); }
}
// Sửa: biến cục bộ trong method; bean singleton chỉ giữ dependency bất biến
```

**2. Đọc rồi ghi qua JPA, kể cả trong `@Transactional`:**

```java
@Transactional
void withdraw(long id, long amount) {
    Account a = repo.findById(id).orElseThrow();      // hai request cùng đọc balance = 100
    a.setBalance(a.getBalance() - amount);            // cùng ghi 100 - amount: lost update
}
```

`@Transactional` với READ COMMITTED **không** chặn được. Chọn một: `@Version` (optimistic, retry khi `OptimisticLockException`), `@Lock(PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`), hoặc một câu `UPDATE account SET balance = balance - :amt WHERE id = :id AND balance >= :amt` rồi kiểm số dòng.

**3. "Nếu chưa có thì tạo"** (đăng ký email, tạo ví): hai request cùng thấy "chưa có". Đặt **unique constraint** và bắt `DataIntegrityViolationException` thay vì `existsBy...` rồi `save`.

Test bằng Testcontainers với DB thật và 50 thread xuất phát cùng lúc; H2 có hành vi khoá khác, dễ cho kết quả "xanh" sai.
::::
