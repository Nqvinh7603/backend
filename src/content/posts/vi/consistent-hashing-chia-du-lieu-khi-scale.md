---
status: hidden
title: "Consistent hashing và chia dữ liệu khi scale"
description: "Thêm máy thứ năm vào cụm cache 4 máy, 16 triệu trên 20 triệu key đổi chỗ và database bị dội. Vòng băm giảm con số đó thế nào, kèm router nhỏ bằng TreeMap và số đo khi chạy thật."
date: 2026-12-11
area: system-design
level: mid
access: pro
kind: concept
series: system-design
tags: [consistent-hashing, partitioning, virtual-nodes, cache-cluster, scaling]
---

:::summary
Chia key bằng phép lấy dư theo số máy thì đổi số máy là gần như mọi key đổi chỗ. Consistent hashing đặt máy và key lên cùng một vòng, thêm một máy chỉ dời phần key máy đó nhận. Mỗi máy cần chừng 100 tới 200 điểm trên vòng thì tải mới đều.
:::

Cụm Redis có 4 máy giữ 20 triệu key, key nào vào máy nào thì tính bằng `hash(key) % 4`. Giờ cao điểm thấy hơi căng, team thêm máy thứ năm và đổi 4 thành 5. Khoảng 16 triệu key bỗng "không tìm thấy". Chúng vẫn còn đó, chỉ là phép tính mới trỏ sang máy khác.

Tỉ lệ trúng cache từ 95% rơi xuống khoảng 20%. Trước đây database chỉ phải trả lời 5% số lượt đọc, giờ là 80%, gấp 16 lần. Team thêm máy để giảm tải cho cache, nhưng việc đó lại làm database quá tải.

Một key chỉ ở lại máy cũ khi chia cho 4 và chia cho 5 ra cùng số dư, và cứ 20 số mới có 4 số như vậy. Bớt máy cũng tương tự: 4 xuống 3 thì 75% số key đổi chỗ.

## Cách hash ring chọn máy cho mỗi key

Consistent hashing xếp mọi giá trị băm lên một vòng tròn, gọi là vòng băm (hash ring), giống các số trên mặt đồng hồ. Băm tên từng máy ra một con số rồi chấm nó lên vòng. Băm key ra một con số và cũng chấm lên. Từ chỗ của key đi theo chiều kim đồng hồ, gặp máy nào trước thì key thuộc máy đó.

```mermaid
flowchart TD
  K["Key: hash ra một điểm"] --> R["Vòng 0 … 2^32"]
  R --> N["Đi tới node gần nhất phía sau"]
  A["Thêm node"] --> M["Chỉ đoạn ngay trước nó bị dời"]
```

Thêm một máy là thêm một chấm. Chỉ những key nằm giữa chấm mới và chấm liền trước nó chuyển sang máy mới, các key còn lại vẫn ở máy cũ. Với 5 máy thì trung bình khoảng một phần năm số key phải dời.

## Virtual node giúp chia key đều giữa các máy

Mình chạy thử 100.000 key với 4 máy, mỗi máy một chấm. Kết quả là một máy giữ 49.319 key, máy ít nhất có 13.093. Các chấm rơi ngẫu nhiên nên khoảng cách giữa chúng rất lệch. Thêm máy thứ năm thì nó lấy 29.885 key, tất cả từ đúng một máy bên cạnh.

Cách khắc phục là cho mỗi máy nhiều chấm, gọi là virtual node. Vẫn 100.000 key đó, đặt 160 chấm cho mỗi máy, số key mỗi máy giữ nằm giữa 23.224 và 26.900. Thêm máy thứ năm, 20.923 key phải dời và cả bốn máy cũ cùng góp. Chia lấy dư trên cùng bộ key thì dời 80.142.

Virtual node cũng có ích khi một máy chết. Phần key của nó được chia cho cả ba máy còn lại, thay vì dồn hết lên một máy bên cạnh và làm máy đó quá tải theo. Máy nào có cấu hình mạnh gấp đôi thì cho gấp đôi số chấm.

```java
class ConsistentHashRouter {
    private final TreeMap<Long, String> ring = new TreeMap<>();
    private static final int VNODES = 160;

    void addNode(String node) {
        for (int i = 0; i < VNODES; i++) ring.put(hash(node + "#" + i), node);
    }

    String route(String key) {
        var e = ring.ceilingEntry(hash(key));                  // chấm đầu tiên từ chỗ key đi tới
        return (e != null ? e : ring.firstEntry()).getValue(); // hết vòng thì quay về đầu
    }

    private long hash(String s) {                              // Guava; cần hash rải đều
        return Hashing.murmur3_128().hashString(s, UTF_8).asLong();
    }
}
```

`TreeMap` giữ các chấm theo thứ tự, `ceilingEntry` tìm chấm gần nhất phía sau. Quên dòng quay về đầu vòng thì những key nằm sau chấm cuối cùng sẽ gặp `NullPointerException`, lỗi này ít xảy ra nên test thường không phát hiện được. Đừng dùng `String.hashCode()` ở đây, vì các chuỗi gần giống nhau như `node1#1` và `node1#2` cho ra những số sát nhau và các chấm sẽ dồn vào một đoạn của vòng.

## Redis Cluster và giới hạn của consistent hashing

Redis Cluster đã giải quyết việc này bằng cách khác. Nó chia key vào 16.384 hash slot cố định, mỗi máy giữ một số slot, thêm máy thì chuyển bớt slot sang. Đang dùng Redis Cluster thì bạn không cần tự viết vòng băm. Tự viết chỉ hợp lý khi bạn chia key từ phía client cho nhiều cache độc lập, hoặc muốn một người dùng luôn về cùng một server.

Vòng băm cũng có hai việc nó không làm được. Một key được đọc quá nhiều (hot key) vẫn nằm trọn trên một máy, phải [xử lý riêng](https://steelreed.com/interview/caching-redis/redis-latency-hot-key-big-key/). Và key đã băm thì mất thứ tự, muốn lấy một khoảng key liền nhau phải hỏi mọi máy.

## Bài tập

### Bài 1: Tìm lỗi trong router consistent hashing do AI viết

AI viết đoạn này và ghi chú "consistent hashing, thêm máy chỉ dời ít key". Nó sai ở đâu, và test nào chứng minh được?

```java
String route(String key) {
    List<String> nodes = new ArrayList<>(ring.values());
    return nodes.get(Math.floorMod(key.hashCode(), nodes.size()));
}
```

::::deep[Lời giải Bài 1]
Code có tạo vòng băm nhưng không dùng tới thứ tự các chấm trên vòng. Đoạn này vẫn chia lấy dư, chỉ là trên danh sách dài hơn vì mỗi máy lặp lại 160 lần. Phải tìm chấm phía sau bằng `ceilingEntry`.

Test: lấy 100.000 key, ghi lại máy của từng key khi có 4 máy, thêm máy thứ năm rồi đếm số key đổi máy. Chạy thử với đoạn trên ra 78.717, trong khi router đúng ra khoảng 20.000. Đặt ngưỡng 25.000 là test bắt được ngay.
::::

Chia database ra nhiều máy cũng gặp vấn đề này, và cách làm phổ biến hơn ở đó là [logical shard](https://steelreed.com/posts/sharding-chon-shard-key-va-resharding/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| consistent hashing | /kənˈsɪs.tənt ˈhæʃ.ɪŋ/ | băm nhất quán | "Consistent hashing moves only about one N-th of the keys." |
| hash ring | /hæʃ rɪŋ/ | vòng hash | "Each node owns the arc of the hash ring before it." |
| virtual node | /ˈvɝː.tʃu.əl noʊd/ | node ảo | "We give each server 160 virtual nodes to even out the load." |
| rebalance | /ˌriːˈbæl.əns/ | chia lại dữ liệu | "Adding a node triggers a small rebalance, not a full reshuffle." |
| hot key | /hɑːt kiː/ | key bị truy cập dồn | "Consistent hashing doesn't help with a hot key." |
