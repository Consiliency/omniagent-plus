import { describe, it } from "vitest";

import { assertAdapterDependencyDirection } from "../../../tests/helpers/adapter-dependency-direction.js";

const packageRoot = new URL("../", import.meta.url);
const sourceRoot = new URL("./", import.meta.url);
const disallowedImportPatterns = [
  /governed-pipeline/i,
  /agent-harness\/(?!adapter)/i,
  /phase[_-]loop_runtime/i,
  /\.phase-loop\//,
];

describe("dependency direction", () => {
  it("keeps the adapter package on public provider contracts and local fixtures only", () => {
    assertAdapterDependencyDirection({
      packageRoot,
      sourceRoot,
      disallowedImportPatterns,
    });
  });
});
