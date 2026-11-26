// k6 load test for a STAGING deployment (never production).
// Install k6: https://grafana.com/docs/k6/latest/set-up/install-k6/
// Run:  k6 run -e BASE_URL=https://staging.example.com -e PLACE=pahalgam loadtest/k6-browse.js
// One machine = one IP, so raise limits on staging first, e.g. RATE_LIMIT_API_MAX=100000.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const PLACE = __ENV.PLACE || 'pahalgam';

export const options = {
  scenarios: {
    browse: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 100 },
        { duration: '5m', target: 300 },
        { duration: '2m', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{type:api}': ['p(95)<800'],
    'http_req_duration{type:page}': ['p(95)<1200'],
  },
};

export default function () {
  const home = http.get(`${BASE_URL}/`, { tags: { type: 'page' } });
  check(home, { 'home 200': (r) => r.status === 200 });

  const list = http.get(`${BASE_URL}/api/post/getposts?limit=12`, { tags: { type: 'api' } });
  check(list, { 'list 200': (r) => r.status === 200 });

  const post = http.get(`${BASE_URL}/api/post/getposts?slug=${PLACE}`, { tags: { type: 'api' } });
  check(post, { 'post 200': (r) => r.status === 200 });
  const postId = post.json('posts.0._id');

  if (postId) {
    const comments = http.get(`${BASE_URL}/api/comment/getPostComments/${postId}`, { tags: { type: 'api' } });
    check(comments, { 'comments 200': (r) => r.status === 200 });
  }

  const insights = http.get(`${BASE_URL}/api/trip/insights?place=${PLACE}`, { tags: { type: 'api' } });
  check(insights, { 'insights 200': (r) => r.status === 200 });

  const preview = http.get(`${BASE_URL}/post/${PLACE}`, { tags: { type: 'page' } });
  check(preview, { 'preview has og tags': (r) => r.status === 200 && r.body.includes('og:title') });

  sleep(Math.random() * 3 + 1);
}
