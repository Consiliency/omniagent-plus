import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect } from "vitest";

const defaultAllowedPackageImports = new Set(["@consiliency/runtime-provider"]);

export function collectTopLevelImportSpecifiers(sourceRoot: string): string[] {
  return readdirSync(sourceRoot)
    .filter((entry) => entry.endsWith(".ts"))
    .flatMap((entry) => {
      const source = readFileSync(join(sourceRoot, entry), "utf8");
      return [...source.matchAll(/from\s+["']([^"']+)["']/g)].map(
        (match) => match[1]!,
      );
    });
}

export function assertAdapterDependencyDirection(options: {
  readonly packageRoot: URL;
  readonly sourceRoot: URL;
  readonly disallowedImportPatterns: readonly RegExp[];
  readonly allowedPackageImports?: ReadonlySet<string>;
}): void {
  const allowedPackageImports =
    options.allowedPackageImports ?? defaultAllowedPackageImports;
  const packageJson = JSON.parse(
    readFileSync(new URL("package.json", options.packageRoot), "utf8"),
  ) as {
    dependencies?: Record<string, string>;
  };
  const dependencies = Object.keys(packageJson.dependencies ?? {});
  const importSpecifiers = collectTopLevelImportSpecifiers(
    fileURLToPath(options.sourceRoot),
  );

  expect(dependencies.every((entry) => allowedPackageImports.has(entry))).toBe(
    true,
  );

  for (const specifier of importSpecifiers) {
    const allowed =
      specifier.startsWith("./") ||
      specifier.startsWith("../") ||
      specifier.startsWith("node:") ||
      specifier === "vitest" ||
      allowedPackageImports.has(specifier);
    expect(allowed).toBe(true);

    for (const pattern of options.disallowedImportPatterns) {
      expect(pattern.test(specifier)).toBe(false);
    }
  }
}
