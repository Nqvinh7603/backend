---
title: "Sửa field của object đang làm key HashMap hoặc nằm trong TreeSet thì chuyện gì xảy ra?"
level: senior
access: pro
order: 430
subtopic: hashmap-inside
tags: [collections, immutability, hashmap]
posts: [java-collections-ben-trong-jdk, treemap-comparator-va-iterator]
related: [equals-hashcode-contract, hashmap-internals, comparator-contract-pitfalls]
---

## Trả lời ngắn

Collection đặt phần tử theo giá trị **lúc chèn**: bucket theo `hashCode` với `HashMap`, vị trí trong cây theo `compareTo` với `TreeSet`. Sửa field tham gia hash hoặc so sánh làm phần tử **"lạc chỗ"**: `get`/`contains` trả `null`/`false`, `remove` không xoá được, phần tử vẫn chiếm bộ nhớ, **dễ thành memory leak**. **Không có exception nào báo lỗi.**

## 1. Hỏng trông thế nào?

```java
class Key { String code; /* equals/hashCode theo code */ }
Map<Key, String> map = new HashMap<>();
Key k = new Key("A");
map.put(k, "value");
k.code = "B";              // hashCode đổi
map.get(k);                // null (tìm ở bucket của "B")
map.get(new Key("A"));     // null (đúng bucket nhưng equals thất bại)
map.size();                // 1 (entry vẫn còn, không ai lấy ra được)
```

## 2. `TreeSet`/`TreeMap` thì sao?

Cây đỏ-đen giả định **thứ tự giữa các node không đổi**. Sửa khoá làm cây vi phạm bất biến:
- tìm kiếm đi nhầm nhánh;
- có thể thêm được bản trùng;
- các thao tác sau đó cho kết quả không xác định.

`HashSet`, `PriorityQueue` cũng hỏng tương tự.

## 3. Phòng tránh thế nào?

- **Key bất biến**: `String`, `Long`, `UUID`, `record` với field final và kiểu bất biến.
- **`equals`/`hashCode`/`compareTo`** chỉ dựa trên field không đổi (khoá nghiệp vụ, ID).
- **Cần đổi khoá**: `remove` với giá trị cũ → sửa → `put` lại.
- **Entity JPA trong `HashSet`**: `hashCode` theo `id` tự sinh đổi sau `persist`, gây đúng lỗi này; dùng natural key hoặc `hashCode` hằng số theo class.
- **Copy phòng thủ** khi nhận key mutable (`Date`, `List`) từ ngoài vào.

## 4. Production có triệu chứng gì?

- Cache cục bộ **tăng mãi** dù hit rate thấp.
- `Set` báo **không chứa** phần tử vừa thêm.
- `remove` trả `false` không rõ lý do.
- Heap dump có nhiều entry với key "giống nhau".

## Tóm tắt

- Vị trí phần tử chốt lúc chèn theo hash/compare.
- Sửa field dùng trong hash/compare: phần tử lạc chỗ, không exception.
- Hậu quả: `get` null, `remove` hỏng, memory leak.
- Key phải bất biến; cần đổi thì remove → sửa → put.

## Câu hỏi nối tiếp

- **Vì sao `String` là key tốt?** Bất biến, và cache sẵn `hashCode` sau lần tính đầu.
- **Cách nhanh nhất để có key đúng?** `record` (Java 16+) với component bất biến.
- **Bẫy:** "Chỉ `HashMap` bị ảnh hưởng." `TreeMap`, `TreeSet`, `HashSet`, `PriorityQueue` đều hỏng khi phần tử bị sửa sau khi chèn.
