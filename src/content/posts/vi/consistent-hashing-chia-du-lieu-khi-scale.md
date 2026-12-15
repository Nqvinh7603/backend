---
status: hidden
title: "Consistent hashing và chia dữ liệu khi scale"
description: "Vì sao chia key bằng hash % N làm gần hết key đổi chỗ khi thêm máy, vòng hash chỉ dời khoảng 1/N key thế nào, virtual node giúp tải đều ra sao, và một ConsistentHashRouter nhỏ bằng TreeMap trong Java."
date: 2026-12-11
area: system-design
level: mid
access: pro
kind: concept
series: system-design
tags: [consistent-hashing, partitioning, virtual-nodes, cache-cluster, scaling]
---

:::summary
```mermaid
flowchart TD
  K["Key: hash ra một điểm"] --> R["Vòng 0 … 2^32"]
  R --> N["Đi tới node gần nhất phía sau"]
  A["Thêm node"] --> M["Chỉ đoạn ngay trước nó bị dời"]
```

- `hash % N` đổi N từ 4 lên 5 là khoảng **80% key** đổi máy.
- **Consistent hashing** đặt node và key lên một vòng; thêm node chỉ dời **~1/N key**.
- **Virtual node** (100–200 điểm mỗi máy) làm tải đều và cho máy mạnh nhận nhiều hơn.
- Dùng cho cụm cache, chia dữ liệu, sticky routing; Redis Cluster dùng 16.384 slot cố định cho cùng mục đích.
- Không chữa **hot key**: một key nóng vẫn nằm trên đúng một máy.

**Đọc tiếp nếu:** bạn sắp thêm máy vào cụm cache hay cụm dữ liệu mà không muốn DB bị dội.
:::

## 1. Vấn đề

Cụm Redis 4 máy, 20 triệu key, chia bằng `hash(key) % 4`. Thêm máy thứ 5 lúc cao điểm: khoảng 16 triệu key bỗng "không thấy", tỉ lệ cache hit rơi từ 95% xuống 20%, DB nhận gấp 15 lần truy vấn và chậm theo.

## 2. Ý chính

Như chia thư theo số nhà: nếu quy tắc là "số nhà chia cho số người đưa thư", thêm một người là gần như mọi nhà đổi người phụ trách. Consistent hashing đổi quy tắc: xếp nhà và người đưa thư lên **một vòng tròn**, nhà nào thuộc người đứng gần nhất phía sau nó. Thêm người mới chỉ lấy bớt một đoạn của người bên cạnh.

| Cách chia | Thêm máy thứ 5 vào 4 máy | Máy chết |
| --- | --- | --- |
| `hash % N` | ~80% key đổi máy | ~75% key đổi máy (4 → 3) |
| Vòng hash | ~20% key, lấy từ một hàng xóm | tải dồn sang một hàng xóm |
| Vòng + virtual node | ~20% key, lấy đều từ mọi máy | tải chia đều cho mọi máy |

### 2.1 Virtual node để làm gì?

Với 4 máy, 4 điểm trên vòng rơi lệch nhau: một máy có thể ôm nửa vòng. Đặt mỗi máy **100–200 điểm ảo** thì các đoạn nhỏ và đều. Máy mạnh gấp đôi thì cho gấp đôi số điểm.

| Dùng khi | Không dùng khi |
| --- | --- |
| Số máy thay đổi (scale, máy chết) | Số máy cố định và hiếm khi đổi |
| Cụm cache phía client, chia dữ liệu tự làm | Đã có sẵn cơ chế slot (Redis Cluster, Kafka partition) |
| Muốn dời ít dữ liệu nhất khi resize | Cần truy vấn theo khoảng (range) trên key |

## 3. Trong Java

```java
class ConsistentHashRouter {
    private final TreeMap<Long, String> ring = new TreeMap<>();
    private static final int VNODES = 160;

    void addNode(String node) {
        for (int i = 0; i < VNODES; i++) ring.put(hash(node + "#" + i), node);
    }

    String route(String key) {
        var e = ring.ceilingEntry(hash(key));          // điểm đầu tiên phía sau key
        return (e != null ? e : ring.firstEntry()).getValue(); // hết vòng thì quay về đầu
    }

    private long hash(String s) {                      // cần hash rải đều, không dùng String.hashCode
        return Hashing.murmur3_128().hashString(s, UTF_8).asLong();
    }
}
// 4 node, 100.000 key, thêm node thứ 5: ~20.000 key đổi node (hash % N: ~80.000)
```

Ngôn ngữ khác: Go có `stathat/consistent`; Node.js có `hashring`.

## 4. Làm việc với AI

**Giao cho AI:** viết router, test đếm số key đổi node khi thêm và bớt máy.

**Tự kiểm:**

- [ ] Hàm hash rải đều (murmur, xxHash), không phải `String.hashCode`.
- [ ] Có virtual node, số điểm cấu hình được.
- [ ] Hết vòng thì quay về điểm đầu (`firstEntry`).
- [ ] Có test: thêm 1 máy vào N máy, số key đổi chỗ xấp xỉ 1/(N+1).

## 5. Bài tập

### Bài 1: Duyệt code AI viết

AI viết router "consistent hashing" như sau và nói "thêm máy chỉ dời ít key":

```java
String route(String key) {
    List<String> nodes = new ArrayList<>(ring.values());
    return nodes.get(Math.floorMod(key.hashCode(), nodes.size()));
}
```

::::deep[Lời giải Bài 1]
- Đây vẫn là `hash % N`, chỉ đổi chỗ lấy danh sách máy: thêm máy là ~80% key đổi chỗ. Phải tìm điểm phía sau trên vòng bằng `ceilingEntry`.
- `ring.values()` lặp mỗi máy 160 lần; danh sách dài hơn nhưng vẫn là chia lấy dư.
- Test chứng minh: 100.000 key, đếm key đổi máy khi 4 → 5; kết quả đúng phải gần 20.000.
::::

## Tóm tắt

- `hash % N` + đổi N = gần hết key đổi chỗ.
- Vòng hash: key thuộc node gần nhất phía sau; thêm node chỉ dời ~1/N key.
- Virtual node làm tải đều và chia theo sức máy.
- Không chữa hot key; key nóng vẫn ở một máy.

Đọc thêm: [Sharding: chọn shard key và resharding](/posts/sharding-chon-shard-key-va-resharding).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| consistent hashing | /kənˈsɪs.tənt ˈhæʃ.ɪŋ/ | băm nhất quán | "Consistent hashing moves only about one N-th of the keys." |
| hash ring | /hæʃ rɪŋ/ | vòng hash | "Each node owns the arc of the hash ring before it." |
| virtual node | /ˈvɝː.tʃu.əl noʊd/ | node ảo | "We give each server 160 virtual nodes to even out the load." |
| rebalance | /ˌriːˈbæl.əns/ | chia lại dữ liệu | "Adding a node triggers a small rebalance, not a full reshuffle." |
| hot key | /hɑːt kiː/ | key bị truy cập dồn | "Consistent hashing doesn't help with a hot key." |
