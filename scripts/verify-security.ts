import assert from "node:assert/strict";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const cookie = res.headers.get("set-cookie");
  assert.ok(cookie, "Session cookie must be set");
  return cookie.split(";")[0];
}

async function run() {
  console.log(`Testing RBAC & Document Security against ${BASE}...\n`);

  // 1. Unauthenticated requests must be blocked with 401
  const unauthRes = await fetch(`${BASE}/api/employees`);
  assert.equal(unauthRes.status, 401, "Unauthenticated /api/employees must return 401");
  const unauthDoc = await fetch(`${BASE}/api/documents`);
  assert.equal(unauthDoc.status, 401, "Unauthenticated /api/documents must return 401");
  console.log("✅ Unauthenticated access blocked (401)");

  // 2. Authenticate as Super Admin & Employee (Rahul)
  const adminCookie = await login("admin@hyperscriptsolutions.com", "Admin@12345");
  const empCookie = await login("rahul.sharma@hyperscriptsolutions.com", "Employee@123");

  // 3. Employee must be blocked from Admin endpoints (403)
  for (const url of [
    "/api/employees",
    "/api/dashboard/admin",
    "/api/reports/payroll",
    "/api/audit-logs",
  ]) {
    const r = await fetch(`${BASE}${url}`, { headers: { Cookie: empCookie } });
    assert.equal(r.status, 403, `Employee must get 403 on ${url}, got ${r.status}`);
  }
  console.log("✅ Employee blocked from all Admin endpoints (403)");

  // 4. Admin can list employees and get another employee's ID
  const empListRes = await fetch(`${BASE}/api/employees`, { headers: { Cookie: adminCookie } });
  const empListJson = (await empListRes.json()) as { data: Array<{ _id: string; employeeCode: string }> };
  const rahul = empListJson.data.find((e) => e.employeeCode === "HS-0001")!;
  const ananya = empListJson.data.find((e) => e.employeeCode === "HS-0002")!;
  assert.ok(rahul && ananya);

  // 5. Employee CANNOT view another employee's profile, attendance, documents, or salary slips
  const otherProfile = await fetch(`${BASE}/api/employees/${ananya._id}`, {
    headers: { Cookie: empCookie },
  });
  assert.equal(otherProfile.status, 403, "Employee cannot view another employee profile");
  const otherAtt = await fetch(`${BASE}/api/attendance?employeeId=${ananya._id}`, {
    headers: { Cookie: empCookie },
  });
  assert.equal(otherAtt.status, 403, "Employee cannot view another employee attendance");
  console.log("✅ Employee data isolation enforced (403 on cross-employee access)");

  // 6. Employee CANNOT edit own profile, mark attendance, or generate payroll
  const editSelf = await fetch(`${BASE}/api/employees/${rahul._id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: empCookie },
    body: JSON.stringify({ monthlyFixedSalary: 999999 }),
  });
  assert.equal(editSelf.status, 403, "Employee cannot edit own salary/profile");

  const markAtt = await fetch(`${BASE}/api/attendance`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: empCookie },
    body: JSON.stringify({ employeeId: rahul._id, date: "2026-12-21", status: "present" }),
  });
  assert.equal(markAtt.status, 403, "Employee cannot modify attendance");

  const genPay = await fetch(`${BASE}/api/payroll/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: empCookie },
    body: JSON.stringify({ month: "2026-12" }),
  });
  assert.equal(genPay.status, 403, "Employee cannot trigger payroll");
  console.log("✅ Employee write restrictions enforced (profile, attendance, payroll)");

  // 7. Signed private document download works for owner and fails with tampered token
  const docsRes = await fetch(`${BASE}/api/documents`, { headers: { Cookie: empCookie } });
  const docsJson = (await docsRes.json()) as { data: Array<{ _id: string }> };
  assert.ok(docsJson.data.length > 0, "Rahul should see his seeded offer letter");
  const docId = docsJson.data[0]._id;

  const signedRes = await fetch(`${BASE}/api/documents/${docId}/signed-url`, {
    headers: { Cookie: empCookie },
  });
  const signedJson = (await signedRes.json()) as { data: { url: string } };
  assert.ok(signedJson.data.url.includes("token="));

  // Direct download without token must fail
  const noTokenDl = await fetch(`${BASE}/api/documents/${docId}/download`, {
    headers: { Cookie: empCookie },
  });
  assert.equal(noTokenDl.status, 403, "Document download without signed token must fail");

  // Tampered token must fail
  const tamperedDl = await fetch(`${BASE}/api/documents/${docId}/download?token=abc.def`, {
    headers: { Cookie: empCookie },
  });
  assert.equal(tamperedDl.status, 403, "Tampered token must fail");

  // Valid signed URL with authenticated session succeeds
  const validDl = await fetch(`${BASE}${signedJson.data.url}`, { headers: { Cookie: empCookie } });
  assert.equal(validDl.status, 200, "Valid signed URL download must succeed for owner");
  // Same signed URL with DIFFERENT user (admin != rahul token userId) fails token user mismatch
  const wrongUserDl = await fetch(`${BASE}${signedJson.data.url}`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(wrongUserDl.status, 403, "Signed URL bound to one user must fail for another user");
  console.log("✅ Private document signed URL security verified");

  // 8. PDF Salary Slip generation succeeds for owner
  const slipsRes = await fetch(`${BASE}/api/salary-slips`, { headers: { Cookie: empCookie } });
  const slipsJson = (await slipsRes.json()) as { data: Array<{ _id: string }> };
  assert.ok(slipsJson.data.length > 0, "Rahul should have a finalized salary slip");
  const pdfRes = await fetch(`${BASE}/api/salary-slips/${slipsJson.data[0]._id}/pdf`, {
    headers: { Cookie: empCookie },
  });
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
  const pdfBytes = await pdfRes.arrayBuffer();
  assert.ok(pdfBytes.byteLength > 1000, "PDF salary slip should be non-trivial");
  console.log(`✅ Branded PDF salary slip generated (${pdfBytes.byteLength} bytes)`);

  // 9. CRM Integration API enforces API key and hides sensitive salary data
  const crmBad = await fetch(`${BASE}/api/integration/employees`);
  assert.equal(crmBad.status, 401);
  const crmOk = await fetch(`${BASE}/api/integration/employees`, {
    headers: { "x-api-key": process.env.INTEGRATION_API_KEY || "hs-crm-integration-dev-key-change-in-production" },
  });
  assert.equal(crmOk.status, 200);
  const crmJson = (await crmOk.json()) as { data: Array<Record<string, unknown>> };
  assert.equal(crmJson.data[0].monthlyFixedSalary, undefined, "CRM endpoint must not leak salary");
  console.log("✅ CRM integration endpoint verified (API key required, zero salary leak)");

  console.log("\n🎉 All security & RBAC verification checks passed!");
}

run().catch((err) => {
  console.error("Security test failed:", err);
  process.exit(1);
});
