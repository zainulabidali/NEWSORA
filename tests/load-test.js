/**
 * k6 Load Test Script for KeralaPulse News Portal
 * Target: 500 concurrent virtual users, p95 response time < 500ms, error rate < 1%.
 * Run: k6 run tests/load-test.js
 */
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "30s", target: 50 },
    { duration: "1m", target: 250 },
    { duration: "1m", target: 500 },
    { duration: "30s", target: 0 }
  ],
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"]
  }
};

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:5000";

export default function () {
  const homeRes = http.get(`${BASE_URL}/`);
  check(homeRes, {
    "homepage status 200": (r) => r.status === 200
  });

  sleep(1);

  const catRes = http.get(`${BASE_URL}/category.html?slug=kerala`);
  check(catRes, {
    "category page status 200": (r) => r.status === 200
  });

  sleep(1);

  const searchRes = http.get(`${BASE_URL}/search.html?q=kerala`);
  check(searchRes, {
    "search page status 200": (r) => r.status === 200
  });

  sleep(1);
}
