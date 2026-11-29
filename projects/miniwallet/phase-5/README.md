# Phase 5: Vận hành: requirement thành test, probe, metric, shard / Operate: requirements as tests, probes, metrics, sharding

```bash
cd starter && ./mvnw verify   # không cần Docker để chạy test / no Docker for the tests
```

Xong khi lệnh trên báo BUILD SUCCESS. / Done when it prints BUILD SUCCESS.

| Test nghiệm thu / Acceptance test | Bài tập / Labs |
| --- | --- |
| `TopupRequirementsAcceptanceTest` | phong-van-system-design-quy-trinh-va-yeu-cau |
| `OperabilityAcceptanceTest` | uoc-luong-back-of-the-envelope, nguyen-tac-scalability-performance-availability |
| `ShardingAcceptanceTest` | sharding-chon-shard-key-va-resharding |

Cần viết / To write: `TopupService.create`, `application.properties` (actuator), `ModuloShardRouter`, `ConsistentHashRouter`.

`solution/` có thêm `Dockerfile`, `compose.yaml` (2 instance sau nginx), `load/topups.js` (k6) cho các bài đo tải; `phan-tich-trade-off-nhu-senior` là ADR, không có test. / `solution/` also ships a `Dockerfile`, `compose.yaml` (2 instances behind nginx) and `load/topups.js` (k6) for the load labs; `phan-tich-trade-off-nhu-senior` is an ADR, not a test.
