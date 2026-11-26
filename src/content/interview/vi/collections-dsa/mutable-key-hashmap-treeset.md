---
title: "Sửa field của object đang làm key HashMap hoặc nằm trong TreeSet thì chuyện gì xảy ra?"
level: senior
access: pro
order: 230
tags: [collections, immutability, hashmap]
posts: [java-collections-ben-trong-jdk, treemap-comparator-va-iterator]
related: [equals-hashcode-contract, hashmap-internals, comparator-contract-pitfalls]
---

## Trả lời ngắn

Collection đặt phần tử vào vị trí dựa trên giá trị lúc **chèn**: bucket theo `hashCode` với `HashMap`, vị trí trong cây theo `compareTo` với `TreeSet`. Sửa field tham gia vào hash hoặc so sánh làm phần tử "lạc chỗ": `get`/`contains` tìm sai bucket hoặc sai nhánh và trả `null`/`false`, `remove` không xoá được, trong khi phần tử vẫn chiếm bộ nhớ — dễ thành memory leak. Không có exception nào báo lỗi.

## Giải thích sâu

```java
class Key { String code; /* equals/hashCode theo code */ }
Map<Key, String> map = new HashMap<>();
Key k = new Key("A");
map.put(k, "value");
k.code = "B";              // hashCode đổi
map.get(k);                // null — tìm ở bucket của "B"
map.get(new Key("A"));     // null — đúng bucket nhưng equals thất bại
map.size();                // 1 — entry vẫn còn, không ai lấy ra được
```

Với `TreeSet`/`TreeMap`, cây đỏ-đen giả định thứ tự giữa các node không đổi. Sửa khoá làm cây vi phạm bất biến: tìm kiếm đi nhầm nhánh, có thể thêm được bản trùng, và các thao tác sau đó cho kết quả không xác định.

### Phòng tránh

- Key nên **bất biến**: `String`, `Long`, `UUID`, `record` với field final và kiểu bất biến.
- `equals`/`hashCode`/`compareTo` chỉ dựa trên field không đổi (khoá nghiệp vụ, ID).
- Cần đổi khoá: `remove` với giá trị cũ → sửa → `put` lại.
- JPA entity trong `HashSet`: `hashCode` theo `id` sinh tự động thay đổi sau `persist`, gây đúng lỗi này; dùng natural key hoặc `hashCode` hằng số theo class.
- Copy phòng thủ khi nhận key mutable (`Date`, `List`) từ ngoài vào.

### Triệu chứng trong production

Cache cục bộ tăng mãi dù hit rate thấp, `Set` báo không chứa phần tử bạn vừa thêm, `remove` trả `false` không rõ lý do. Heap dump cho thấy nhiều entry có key "giống nhau".

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `String` vì sao là key tốt? Bất biến, và cache sẵn `hashCode` sau lần tính đầu.
- Ý ghi điểm: liên hệ với `record` trong Java 16+ như cách nhanh nhất để có key đúng.
- **Hiểu lầm thường gặp:** chỉ `HashMap` bị ảnh hưởng. `TreeMap`, `TreeSet`, `HashSet`, `PriorityQueue` đều hỏng khi phần tử bị sửa sau khi chèn.
