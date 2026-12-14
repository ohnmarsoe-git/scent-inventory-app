import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serviceRoleKeyProblem } from "./service-role";

describe("serviceRoleKeyProblem", () => {
  it("rejects a missing key", () => {
    assert.match(serviceRoleKeyProblem("") ?? "", /not configured/);
  });

  it("rejects a publishable key", () => {
    assert.match(
      serviceRoleKeyProblem("sb_publishable_example") ?? "",
      /publishable\/anon/,
    );
  });

  it("accepts a secret-style service key", () => {
    assert.equal(serviceRoleKeyProblem("sb_secret_example"), null);
  });
});
