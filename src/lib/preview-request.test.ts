import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { fetchPreviewRequest } from "./preview-request";

const url = "https://deploy.example/_serverFn/preview";
const init: RequestInit = {
  method: "POST",
  headers: { Authorization: "Bearer test-session", "content-type": "application/json" },
  body: '{"data":{"projectId":"test-project","envOverrides":{"PUBLIC_NAME":"preview"}}}',
};

function rejectedRedirect(destination: string): Response {
  const response = new Response("expected POST method. Got GET", { status: 405 });
  Object.defineProperties(response, {
    redirected: { value: true },
    url: { value: destination },
  });
  return response;
}

describe("preview POST transport", () => {
  test("replays a method-rejected same-endpoint redirect with the original POST body and auth", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const success = new Response("preview result");
    const transport: typeof fetch = async (input, options) => {
      calls.push({ url: String(input), init: options });
      return calls.length === 1 ? rejectedRedirect(`${url}?canonical=1`) : success;
    };
    assert.equal(await fetchPreviewRequest(url, init, transport), success);
    assert.equal(calls.length, 2);
    assert.equal(calls[1]?.url, `${url}?canonical=1`);
    assert.equal(calls[1]?.init?.method, "POST");
    assert.equal(calls[1]?.init?.body, init.body);
    assert.equal(new Headers(calls[1]?.init?.headers).get("Authorization"), "Bearer test-session");
    assert.equal(calls[1]?.init?.redirect, "manual");
  });

  test("never sends a second request for success, build errors, or non-redirect method errors", async () => {
    for (const status of [200, 401, 405, 500]) {
      let count = 0;
      const response = new Response(null, { status });
      const transport: typeof fetch = async () => { count++; return response; };
      assert.equal(await fetchPreviewRequest(url, init, transport), response);
      assert.equal(count, 1);
    }
  });

  test("refuses to replay credentials on another origin or another endpoint", async () => {
    for (const destination of ["https://other.example/_serverFn/preview", "https://deploy.example/auth"]) {
      let count = 0;
      const transport: typeof fetch = async () => { count++; return rejectedRedirect(destination); };
      await assert.rejects(fetchPreviewRequest(url, init, transport), /redirected away/);
      assert.equal(count, 1);
    }
  });

  test("does not replay GET requests", async () => {
    let count = 0;
    const response = rejectedRedirect(url);
    const transport: typeof fetch = async () => { count++; return response; };
    assert.equal(await fetchPreviewRequest(url, { method: "GET" }, transport), response);
    assert.equal(count, 1);
  });
});