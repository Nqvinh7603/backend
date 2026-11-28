---
title: "sorted, distinct, limit, skip trong Stream hoạt động thế nào? Có gì tốn kém?"
level: junior
access: free
order: 1200
tags: [stream, sorting]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, heap-priorityqueue-top-k, comparable-vs-comparator, offset-vs-keyset-pagination]
---

## Trả lời ngắn

Cả bốn là **thao tác trung gian**. **`sorted`** sắp xếp (theo `Comparable` hoặc `Comparator`), **`distinct`** bỏ trùng theo **`equals`/`hashCode`**, **`limit(n)`** lấy n phần tử đầu và **dừng sớm**, **`skip(n)`** bỏ n phần tử đầu. `sorted` và `distinct` là **stateful** (phải nhớ dữ liệu), nên tốn bộ nhớ hơn `limit`/`skip`.

## 1. Mỗi thao tác làm gì?

```java
List<Integer> xs = List.of(5, 3, 5, 1, 9, 3);
xs.stream().sorted().toList();                    // [1, 3, 3, 5, 5, 9]
xs.stream().distinct().toList();                  // [5, 3, 1, 9] (giữ thứ tự gặp đầu tiên)
xs.stream().limit(2).toList();                    // [5, 3]
xs.stream().skip(4).toList();                     // [9, 3]
users.stream().sorted(Comparator.comparing(User::age).reversed()).toList();
```

## 2. Thứ tự gọi có quan trọng không?

Có, kết quả khác nhau:

| Pipeline | Ý nghĩa |
|---|---|
| `sorted().limit(10)` | 10 phần tử **nhỏ nhất** |
| `limit(10).sorted()` | 10 phần tử **đầu tiên**, rồi mới sắp |
| `distinct().limit(5)` | 5 giá trị khác nhau đầu tiên |
| `skip(20).limit(10)` | "trang 3", mỗi trang 10 phần tử |

Nên đặt `filter` **trước** `sorted` để bớt dữ liệu phải sắp.

## 3. Cái nào tốn kém?

| Thao tác | Loại | Chi phí |
|---|---|---|
| `sorted` | stateful, chặn | gom **toàn bộ** phần tử rồi mới sắp: O(n log n), O(n) bộ nhớ |
| `distinct` | stateful | giữ một `HashSet` các giá trị đã gặp |
| `limit` | short-circuit | dừng ngay khi đủ n, chạy được với stream vô hạn |
| `skip` | nhẹ | vẫn phải duyệt qua n phần tử bị bỏ |

`sorted` không bao giờ dừng sớm: `Stream.iterate(1, i -> i + 1).sorted().limit(3)` chạy mãi.

## 4. Bỏ trùng theo một field thì sao?

`distinct()` dùng `equals` của cả object. Muốn bỏ trùng theo email:

```java
Collection<User> uniqueByEmail = users.stream()
    .collect(toMap(User::email, u -> u, (a, b) -> a, LinkedHashMap::new))
    .values();                                  // giữ bản đầu tiên mỗi email
```

## Tóm tắt

- `sorted` sắp, `distinct` bỏ trùng theo `equals`/`hashCode`, `limit` lấy đầu, `skip` bỏ đầu.
- `sorted`/`distinct` stateful và tốn bộ nhớ; `limit` dừng sớm.
- Thứ tự gọi đổi kết quả: `sorted().limit()` khác `limit().sorted()`.
- `filter` trước `sorted`.

## Câu hỏi nối tiếp

- **Top 10 trong vài triệu phần tử?** `sorted().limit(10)` vẫn sắp cả mảng; dùng `PriorityQueue` kích thước 10 để còn O(n log k), hoặc để DB làm `ORDER BY ... LIMIT 10`.
- **Phân trang bằng `skip/limit` trên list lấy từ DB?** Sai chỗ: đã kéo hết dữ liệu về rồi mới cắt. Phân trang trong SQL, và với bảng lớn dùng keyset thay cho `OFFSET`.
- **`sorted()` trên object không `Comparable`?** `ClassCastException` lúc chạy; truyền `Comparator`.
- **Bẫy:** "`distinct()` bỏ trùng theo id." Nó theo `equals`; class chưa override `equals` thì mọi object đều khác nhau.

::::deep[Parallel stream và thứ tự gặp]
- Trên parallel stream có thứ tự (từ `List`), `limit`, `skip`, `distinct` phải giữ đúng thứ tự gặp nên tốn đồng bộ; gọi `.unordered()` nếu không cần thứ tự để chúng chạy nhanh hơn.
- `sorted` là ổn định (stable) với stream có thứ tự: phần tử bằng nhau giữ thứ tự ban đầu.
- Java 9 thêm `takeWhile`/`dropWhile`: giống `limit`/`skip` nhưng theo điều kiện, hợp với dữ liệu đã sắp.
::::
