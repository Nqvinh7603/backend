---
title: "Scale WebSocket ra nhiều instance thế nào? Simple broker khác broker relay ra sao?"
level: senior
access: pro_only
order: 360
subtopic: protocols
tier: extended
tags: [websocket, stomp, scaling]
posts: [giao-tiep-realtime-va-message-broker]
related: [spring-websocket-stomp-how-it-works, realtime-push-websocket-sse, http-vs-websocket]
quiz:
  question: "App chat dùng simple broker của Spring, chạy 2 instance sau load balancer. User A nối vào instance 1, user B vào instance 2, cùng subscribe `/topic/room1`. A gửi tin thì B có nhận không?"
  options:
    - "Có: load balancer tự phát tin sang instance 2"
    - "Có: simple broker tự đồng bộ giữa các instance"
    - "Có, nhưng chậm vài giây"
    - "Không: simple broker của instance 1 chỉ biết subscriber của chính nó"
  answer: 3
  why: "Simple broker giữ subscription trong RAM của từng instance và không phù hợp cho cluster. Tin của A được xử lý ở instance 1, nơi không có subscription nào của B."
  wrong:
    - "Load balancer chỉ chia kết nối; nó không hiểu và không phát lại tin STOMP."
    - "Simple broker không có cơ chế đồng bộ nào giữa các instance."
    - "Tin không đến chậm mà là không bao giờ đến instance 2."
---

## Trả lời ngắn

Simple broker giữ subscription trong RAM của từng instance, nên tin phát ở instance A không tới client ở instance B. Giải pháp: **broker relay** chuyển tin qua một broker ngoài như RabbitMQ.

| | Simple broker | Broker relay |
|---|---|---|
| Chạy ở | RAM của app | Broker ngoài |
| Nhiều instance | Không | Có |
| Tính năng STOMP | Một phần | Đầy đủ |

**3 ý phải nói:**

1. Simple broker chỉ hợp một instance.
2. Nhiều instance: relay sang RabbitMQ hoặc ActiveMQ.
3. Client tự reconnect khi instance tắt.

## 1. Broker relay cấu hình thế nào?

```java
public void configureMessageBroker(MessageBrokerRegistry registry) {
    registry.enableStompBrokerRelay("/topic", "/queue");
    registry.setApplicationDestinationPrefixes("/app");
}
```

Mỗi instance mở kết nối TCP tới broker, chuyển tin lên đó và nhận tin từ đó để đẩy xuống client của mình. Mọi instance dùng chung một broker nên ai cũng nhận được tin.

## 2. Tin riêng cho một user thì sao?

Gửi tới `/user/...` có thể không tìm thấy user vì họ đang nối ở instance khác. Bật `userDestinationBroadcast` trong `MessageBrokerRegistry` để các instance khác thử gửi.

## 3. Không dùng STOMP thì làm thế nào?

Cùng một ý: mỗi instance subscribe một kênh pub/sub chung (ví dụ Redis) rồi đẩy tin cho các client đang nối vào mình.

## Câu hỏi nối tiếp

- **Deploy bản mới thì kết nối cũ ra sao?** Bị đóng. Client phải tự kết nối lại và subscribe lại.
- **Một instance giữ được bao nhiêu kết nối?** Tuỳ RAM và giới hạn file descriptor; phải load test mới biết.
- **Bẫy:** "Thêm instance sau load balancer là xong." Với simple broker, user ở hai instance khác nhau không thấy tin của nhau.
