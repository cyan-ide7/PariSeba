/* global __ENV */
import { check, sleep } from 'k6';
import http from 'k6/http';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4000';
const TEST_PINCODE = __ENV.TEST_PINCODE || '700001';
const FALLBACK_AREA_ID = __ENV.TEST_AREA_ID || '10000000-0000-4000-8000-000000000001';
const FALLBACK_CATEGORY_ID = __ENV.TEST_CATEGORY_ID || '20000000-0000-4000-8000-000000000001';

function getTomorrowIsoDate() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return tomorrow.toISOString().slice(0, 10);
}

const TEST_DATE = __ENV.TEST_DATE || getTomorrowIsoDate();

export const options = {
  stages: [
    { duration: '15s', target: 50 },
    { duration: '60s', target: 50 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<800'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  const healthRes = http.get(`${BASE_URL}/v1/health`, {
    tags: { endpoint: 'health' },
  });
  check(healthRes, {
    'health status is 200': (r) => r.status === 200,
    'health status is ok': (r) => {
      const body = r.json();
      return Boolean(body && body.status === 'ok');
    },
  });

  const areaRes = http.get(
    `${BASE_URL}/v1/areas/check?pincode=${encodeURIComponent(TEST_PINCODE)}`,
    {
      tags: { endpoint: 'areas_check' },
    },
  );
  let areaId = FALLBACK_AREA_ID;
  check(areaRes, {
    'areas/check status is 200': (r) => r.status === 200,
    'areas/check returns serviceable boolean': (r) => {
      const body = r.json();
      if (body && body.area && typeof body.area.id === 'string') {
        areaId = body.area.id;
      }
      return Boolean(body && typeof body.serviceable === 'boolean');
    },
  });

  const categoriesRes = http.get(`${BASE_URL}/v1/catalog/categories`, {
    tags: { endpoint: 'catalog_categories' },
  });
  let categoryId = FALLBACK_CATEGORY_ID;
  check(categoriesRes, {
    'catalog/categories status is 200': (r) => r.status === 200,
    'catalog/categories returns array': (r) => {
      const body = r.json();
      if (Array.isArray(body) && body.length > 0 && typeof body[0].id === 'string') {
        categoryId = body[0].id;
      }
      return Array.isArray(body);
    },
  });

  const servicesRes = http.get(
    `${BASE_URL}/v1/catalog/services?areaId=${encodeURIComponent(areaId)}&categoryId=${encodeURIComponent(categoryId)}`,
    {
      tags: { endpoint: 'catalog_services' },
    },
  );
  check(servicesRes, {
    'catalog/services status is 200': (r) => r.status === 200,
    'catalog/services returns array': (r) => Array.isArray(r.json()),
  });

  const slotsRes = http.get(
    `${BASE_URL}/v1/slots?areaId=${encodeURIComponent(areaId)}&categoryId=${encodeURIComponent(categoryId)}&date=${encodeURIComponent(TEST_DATE)}`,
    {
      tags: { endpoint: 'slots' },
    },
  );
  check(slotsRes, {
    'slots status is 200': (r) => r.status === 200,
    'slots returns array': (r) => Array.isArray(r.json()),
  });

  sleep(1);
}
