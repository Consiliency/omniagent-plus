import { describe, expect, it } from "vitest";

import { assertAdapterDependencyDirection } from "../../../tests/helpers/adapter-dependency-direction.js";

const packageRoot = new URL("../", import.meta.url);
const sourceRoot = new URL("./", import.meta.url);
const disallowedImportPatterns = [
  /^(?!\.{1,2}\/).*agent-harness/i,
  /^(?!\.{1,2}\/).*phase[_-]loop/i,
  /\.phase-loop\//,
];

describe("dependency direction", () => {
  it("keeps the adapter package on public provider contracts and local fixtures only", () => {
    assertAdapterDependencyDirection({
      packageRoot,
      sourceRoot,
      disallowedImportPatterns,
    });
    expect(packageRoot.pathname).toContain("/packages/governed-pipeline-adapter/");
  });
});
