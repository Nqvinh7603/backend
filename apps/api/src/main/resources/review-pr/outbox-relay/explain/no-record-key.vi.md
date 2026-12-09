# Record không có key, nên event của một đơn rơi vào nhiều partition

`new ProducerRecord<>(topic, payload)` gửi key null. Key null thì producer dùng sticky partitioner: mỗi batch đi vào partition nó đang chọn, nên `OrderCreated`, `OrderPaid` và `OrderCancelled` của đơn 1042 có thể nằm ở ba partition. Kafka chỉ giữ thứ tự trong một partition, mà consumer group đọc các partition song song, nên shipping có thể xử lý `OrderCancelled` trước `OrderPaid` và giao một đơn đã huỷ. `ORDER BY id` cẩn thận trong relay mất tác dụng ngay khi record rời relay.

Sửa: gắn key cho mọi record theo aggregate: `new ProducerRecord<>(event.getTopic(), event.getAggregateId(), event.getPayload())`. Khi đó mọi event của một đơn hash về cùng một partition và tới đúng thứ tự relay đã gửi; `enable.idempotence: true` giữ cho retry không đảo thứ tự.
