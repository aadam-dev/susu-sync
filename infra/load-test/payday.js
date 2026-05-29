import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  scenarios: {
    payday_contribution_flow: {
      executor: "ramping-arrival-rate",
      startRate: 100,
      timeUnit: "1s",
      preAllocatedVUs: 200,
      maxVUs: 10000,
      stages: [
        { target: 300, duration: "30s" },
        { target: 700, duration: "30s" },
        { target: 1000, duration: "60s" },
        { target: 0, duration: "20s" },
      ],
    },
  },
  thresholds: {
    "http_req_duration{route:health}": ["p(95)<200"],
    "http_req_duration{route:quote}": ["p(95)<500"],
    "http_req_duration{route:initiate}": ["p(95)<800"],
    http_req_failed: ["rate<0.02"],
  },
};

const baseUrl = __ENV.BASE_URL || "http://localhost:4000";
const authToken = __ENV.USER_TOKEN;
const groupId = __ENV.GROUP_ID;
const cycleId = __ENV.CYCLE_ID;

export default function () {
  const health = http.get(`${baseUrl}/health`, { tags: { route: "health" } });
  check(health, {
    "status is 200": (r) => r.status === 200,
  });

  if (!authToken || !groupId || !cycleId) {
    sleep(1);
    return;
  }

  const headers = {
    Authorization: `Bearer ${authToken}`,
    "Content-Type": "application/json",
  };
  const quote = http.post(
    `${baseUrl}/payments/quote`,
    JSON.stringify({ groupId, cycleId }),
    { headers, tags: { route: "quote" } },
  );
  check(quote, {
    "quote status is 200": (r) => r.status === 200,
  });

  const initiate = http.post(
    `${baseUrl}/payments/initiate`,
    JSON.stringify({ groupId, cycleId }),
    {
      headers: {
        ...headers,
        "x-idempotency-key": `k6-${__VU}-${Date.now()}`,
      },
      tags: { route: "initiate" },
    },
  );
  check(initiate, {
    "initiate status is 200 or 409": (r) => r.status === 200 || r.status === 409,
  });

  sleep(0.5);
}
