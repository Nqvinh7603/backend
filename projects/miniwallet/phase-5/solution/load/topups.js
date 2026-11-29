// k6 run load/topups.js  (k6 >= 1.0). Tăng dần tới 200 request/s, dừng khi p95 > 300 ms hoặc lỗi > 1%.
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    ramp: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 50,
      maxVUs: 400,
      stages: [
        { target: 50, duration: '30s' },
        { target: 200, duration: '60s' },
        { target: 200, duration: '30s' },
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  const body = JSON.stringify({ accountId: (__VU % 1000) + 1, amount: '10000', clientRequestId: `${__VU}-${__ITER}` });
  const res = http.post(`${BASE}/topups`, body, { headers: { 'Content-Type': 'application/json' } });
  check(res, { 'created or replayed': (r) => r.status === 201 || r.status === 200 || r.status === 422 });
}
