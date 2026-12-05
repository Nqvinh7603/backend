---
title: "Java Collections: List, Set và Map"
description: "Vì sao một lệnh removeAll treo request vài chục giây: chọn List, Set, Map hay Queue theo thao tác gọi nhiều nhất, bảng chọn collection, equals và hashCode trong HashSet, collection không sửa được (List.of, toList), và cách duyệt code collection do AI viết."
date: 2026-11-17
area: dsa
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [java-collections, arraylist, hashset, hashmap, equals-hashcode]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · **2. List, Set, Map** · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

:::summary
```mermaid
flowchart LR
  Q{"Thao tác gọi nhiều nhất"} -->|"theo vị trí, cho trùng"| L["ArrayList"]
  Q -->|"đã có chưa"| S["HashSet"]
  Q -->|"tra theo key"| M["HashMap"]
  Q -->|"lấy ra lần lượt"| D["ArrayDeque, PriorityQueue"]
  Q -->|"gần nhất, theo khoảng"| T["TreeMap, TreeSet"]
```

- Chọn collection theo thao tác gọi nhiều nhất: `contains` trên `ArrayList` là O(n), trên `HashSet` là O(1) trung bình.
- Mặc định `ArrayList`, `HashSet`, `HashMap`, `ArrayDeque`; cần thứ tự chèn thì bản `Linked...`, cần sắp xếp thì bản `Tree...`.
- `HashSet`, `HashMap` dùng `hashCode` chọn bucket, `equals` quyết định trùng: override cả hai, trên cùng các field.
- `List.of`, `Map.of`, `stream().toList()` trả collection không sửa được: `add` ném `UnsupportedOperationException`.
- Xoá lúc duyệt dùng `removeIf`; `list.remove(1)` trên `List<Integer>` xoá theo **index**.

**Đọc tiếp nếu:** bạn đang chọn collection cho một tính năng mới, hoặc sắp duyệt code AI viết có `List`, `Set`, `Map`.
:::

::::sheet
### Collection và Map
Java có hai nhóm container: **`Collection`** chứa tập phần tử, **`Map`** chứa cặp key/value (không kế thừa `Collection`). Chọn theo dữ liệu: cần thứ tự, cần duy nhất hay tra theo key.

| Interface | Đặc điểm | Class hay dùng |
| --- | --- | --- |
| `List` | Có thứ tự, cho trùng | `ArrayList` |
| `Set` | Không trùng | `HashSet`, `TreeSet` |
| `Map` | Key/value, key duy nhất | `HashMap` |
| `Queue`/`Deque` | FIFO, LIFO, ưu tiên | `ArrayDeque`, `PriorityQueue` |

### ArrayList và cách xoá an toàn
**`ArrayList`** là mảng động. Khai báo bằng interface để đổi implementation chỉ sửa một dòng. Xoá lúc duyệt thì dùng **`removeIf`** hoặc `iterator.remove()`.

```java
List<Integer> list = new ArrayList<>();
for (Integer x : list) list.remove(x); // CME
list.removeIf(x -> x < 0);             // đúng
list.remove(1);                // xoá index 1
list.remove(Integer.valueOf(1)); // xoá giá trị 1
```

### HashSet tìm trùng thế nào
`HashSet` là `HashMap` chỉ dùng key: **`hashCode`** chọn bucket (ô bảng băm), **`equals`** quyết định trùng. Class phải override cả hai.

```mermaid
flowchart TD
  A["add(e)"] --> B["hashCode chọn bucket"]
  B --> C{"Bucket có phần tử equals e?"}
  C -->|có| D["Không thêm, trả false"]
  C -->|không| E["Thêm vào bucket, trả true"]
```

### Chọn loại Set
Mặc định **`HashSet`**; cần thứ tự thêm vào thì **`LinkedHashSet`**; cần sắp xếp hoặc truy vấn khoảng thì **`TreeSet`** (cây đỏ-đen).

| Set | Thứ tự duyệt | Chi phí |
| --- | --- | --- |
| `HashSet` | Không đảm bảo | O(1) trung bình |
| `LinkedHashSet` | Thứ tự thêm | O(1) trung bình |
| `TreeSet` | Tăng dần | O(log n) |

### Map gọn từ Java 8
Bỏ kiểu "`get`, kiểm `null`, `put`" bằng các method mới. Hàm trong `merge`/`compute` trả `null` nghĩa là **xoá entry**.

- `getOrDefault(k, 0)`: chỉ đọc
- `merge(word, 1, Integer::sum)`: đếm số lần
- `computeIfAbsent(k, x -> new ArrayList<>())`: tạo khi thiếu
- Nhiều thread dùng chung: `ConcurrentHashMap`

### Ghi nhớ
- `Map` không kế thừa `Collection`.
- Override `equals` thì phải override `hashCode`.
- Xoá lúc duyệt: `removeIf` hoặc `iterator.remove()`.
- Bọc tham số `removeAll` bằng `HashSet` để tránh O(n·m).
### Điểm phỏng vấn
- Vì sao override cả hashCode? → Bằng nhau phải cùng hash, bucket chọn trước.
- HashSet, LinkedHashSet, TreeSet? → Mặc định Hash; giữ thứ tự Linked; sắp xếp Tree.
- ConcurrentHashMap khác synchronizedMap? → Đọc không khoá, ghi chỉ khoá bucket.
### Lỗi thường gặp
- Quên `hashCode`, `HashSet` chứa hai object "bằng nhau".
- `list.remove(1)` trên `List<Integer>` xoá index chứ không phải giá trị.
- `Collections.copy` vào list rỗng: cần size đủ, capacity không tính.
::::

## 1. Vấn đề

Job đồng bộ gọi `active.removeAll(cancelled)` trên hai `ArrayList` 100.000 phần tử. Mỗi phần tử của `active` quét lại cả `cancelled`: khoảng **10¹⁰ phép so sánh**, request treo vài chục giây. Bọc `new HashSet<>(cancelled)` thì còn khoảng 2·10⁵ phép.

## 2. Ý chính

Mỗi collection được dựng để trả lời nhanh **một** câu hỏi; hỏi nó câu khác thì nó vẫn trả lời đúng, chỉ là bằng cách duyệt hết. `List` là hàng người xếp số, `Set` là danh sách khách mời (mỗi người một lần), `Map` là danh bạ tra theo tên.

| Thao tác | `ArrayList` | `HashSet`, `HashMap` | `TreeSet`, `TreeMap` |
| --- | --- | --- | --- |
| `get(i)` theo vị trí | O(1) | không có | không có |
| `contains`, `get(key)` | O(n) | O(1) trung bình | O(log n) |
| Thứ tự duyệt | thứ tự thêm | không đảm bảo | tăng dần |

Python `list`, `set`, `dict` và JavaScript `Array`, `Set`, `Map` cũng vậy: `array.includes` trong vòng lặp là O(n²).

### 2.1 Chọn gì?

Khai báo biến bằng interface (`List<String> x = new ArrayList<>()`) để đổi lựa chọn chỉ sửa một dòng.

| Chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `ArrayList` | duyệt, truy cập theo index, thêm cuối | hay hỏi "có x không" trên nhiều phần tử |
| `HashSet` | blocklist, id đã xử lý | cần thứ tự duyệt ổn định |
| `LinkedHashSet`, `LinkedHashMap` | bỏ trùng hay tra key mà giữ thứ tự chèn, LRU cache | cần sắp theo giá trị |
| `HashMap` | cache, đếm, nhóm theo key | key là object sửa được |
| `TreeSet`, `TreeMap` | bảng xếp hạng, gần nhất, khoảng | chỉ sort một lần lúc in |
| `ArrayDeque`, `PriorityQueue` | hàng đợi, stack, top-k | nhiều thread: `BlockingQueue` |
| `List.of`, `List.copyOf` | hằng số, trả ra ngoài | caller cần `add` |

## 3. Trong Java

Phần lớn lỗi collection nằm ở bốn dòng: `equals`/`hashCode`, xoá lúc duyệt, `remove(int)` và collection không sửa được.

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi"));
names.removeIf(n -> n.startsWith("B"));          // xoá lúc duyệt: đúng
List<Integer> ids = new ArrayList<>(List.of(5, 1, 7));
ids.remove(1);                                   // xoá INDEX 1 -> [5, 7]
ids.remove(Integer.valueOf(7));                  // xoá giá trị 7 -> [5]

record Email(String value) {}                    // record tự sinh equals/hashCode
Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));                // false: size() vẫn là 1

Map<String, Integer> counts = new HashMap<>();
counts.merge("java", 1, Integer::sum);           // chưa có -> 1, có rồi -> cộng 1

List<String> fixed = List.of("a", "b");
fixed.add("c");                                  // UnsupportedOperationException
```

Ngôn ngữ khác: Go không có set, dùng `map[K]struct{}`; Node.js `Set` và `Map` so key bằng `===`, nên hai object cùng nội dung vẫn là hai key.

::::deep[Collection không sửa được và vài API hay dùng sai]
- `List.of`, `Set.of`, `Map.of` **không nhận `null`**: `List.of("a", null)` ném `NullPointerException`, `contains(null)` cũng ném.
- `Map.of` ném lỗi khi key trùng; thứ tự duyệt của `Map.of`, `Set.of` **không xác định**, đừng viết test dựa vào thứ tự in ra.
- `stream().toList()` trả list không sửa được; cần sửa thì `Collectors.toCollection(ArrayList::new)`.
- `Collections.unmodifiableList(list)` là **view**: ai giữ `list` gốc sửa thì view thấy đổi. `List.copyOf` là bản sao độc lập.
- `Arrays.asList(...)` có kích thước cố định, bọc mảng gốc: `set` được, `add` thì không.
- `computeIfAbsent(k, x -> new ArrayList<>()).add(v)` thay cho "`get`, kiểm `null`, `put`".
- Java 21: `getFirst()`, `getLast()`, `reversed()` cho `List`, `Deque`, `LinkedHashSet`. `java.util.Stack` là class cũ kế thừa `Vector`: dùng `ArrayDeque`.
::::

## 4. Làm việc với AI

**Giao cho AI:** chọn collection theo mô tả thao tác, chuyển vòng `contains` lồng nhau sang `Set`, sinh test cho trùng, rỗng, `null`.

**Tự kiểm trong code AI viết:**

- [ ] Không có `contains`, `removeAll`, `indexOf` trên `List` lớn bên trong vòng lặp.
- [ ] Class dùng làm key hay phần tử `Set` override cả `equals` lẫn `hashCode` (hoặc là record).
- [ ] Không xoá trong for-each; dùng `removeIf` hoặc `Iterator.remove()`.
- [ ] `remove` trên `List<Integer>` là đúng ý: index hay giá trị.
- [ ] Không `add` vào kết quả của `List.of`, `stream().toList()`.

## 5. Bài tập

### Bài 1: Duyệt hàm bỏ trùng

AI viết, mô tả "bỏ email trùng, giữ thứ tự". Có 50.000 email. Tìm lỗi, nêu cách chứng minh, sửa.

```java
List<String> dedupe(List<String> emails) {
    List<String> out = new ArrayList<>();
    for (String e : emails) if (!out.contains(e.toLowerCase())) out.add(e);
    return out;
}
```

::::deep[Lời giải Bài 1]
1. `out.contains` là O(n) trong vòng lặp: O(n²), khoảng 1,25·10⁹ phép so sánh với 50.000 email.
2. So bằng `e.toLowerCase()` nhưng thêm `e` gốc: `"A@x.com"` được thêm, rồi `"a@x.com"` không thấy trùng vì `out` chứa bản chữ hoa.

Test: `dedupe(List.of("A@x.com", "a@x.com"))` phải trả 1 phần tử, đang trả 2. Thêm một test 50.000 phần tử đo thời gian.

Sửa: `Set<String> seen = new HashSet<>();` và `if (seen.add(e.toLowerCase(Locale.ROOT))) out.add(e);`. Hoặc `new LinkedHashSet<>(...)` nếu chuẩn hoá trước.
::::

### Bài 2: Đọc sự cố `UnsupportedOperationException`

Sau khi AI refactor `findActiveUsers()` từ vòng `for` sang `users.stream().filter(...).toList()`, endpoint `POST /users/import` trả 500 với `UnsupportedOperationException` tại `ImportService.java:58`, dòng `active.add(newUser)`. Chẩn đoán, sửa.

::::deep[Lời giải Bài 2]
**Chẩn đoán:** `stream().toList()` trả list **không sửa được**; code cũ dùng `new ArrayList<>()` nên `add` chạy. Refactor "không đổi hành vi" đã đổi hợp đồng của giá trị trả về.

**Sửa:** chỗ cần sửa thì tự tạo bản sao: `var active = new ArrayList<>(findActiveUsers());`. Hoặc cho `findActiveUsers` trả `Collectors.toCollection(ArrayList::new)` nếu mọi caller đều sửa. Thêm test gọi `import` qua đường có `add`.
::::

## Tóm tắt

- Chọn collection theo thao tác gọi nhiều nhất; `contains` trên `List` lớn là O(n).
- Mặc định `ArrayList`, `HashSet`, `HashMap`, `ArrayDeque`.
- Key và phần tử `Set` cần `equals` và `hashCode` trên cùng field; record làm sẵn.
- Xoá lúc duyệt dùng `removeIf`; `remove(int)` xoá theo index.
- `List.of`, `stream().toList()` không sửa được.

Đọc thêm: [Phần 3: TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| fail-fast | /feɪl fæst/ | phát hiện lỗi sớm | "ArrayList iterators are fail-fast, not thread-safe." |
| immutable | /ɪˈmjuːtəbəl/ | bất biến | "Map keys should be immutable." |
| key-value pair | /kiː ˈvæljuː pɛər/ | cặp khoá/giá trị | "A map stores key-value pairs, and keys are unique." |
| duplicate | /ˈduːplɪkət/ | phần tử trùng | "The set rejects duplicates, so `add` returns false." |
| hash code | /hæʃ koʊd/ | mã băm | "The hash code picks the bucket; equals settles the tie." |
| bucket | /ˈbʌkɪt/ | ô chứa trong bảng băm | "Two equal objects must land in the same bucket." |
| program to an interface | /ˈproʊɡræm/ | khai báo theo interface | "I program to the List interface so the implementation can change." |
| intersection / difference | /ˌɪntərˈsɛkʃən/ /ˈdɪfrəns/ | phần giao / phần hiệu | "retainAll gives me the intersection, removeAll gives me the difference." |
| business identity | /ˈbɪznəs aɪˈdɛntəti/ | định danh nghiệp vụ | "Equals should be based on the business identity, usually the id." |
