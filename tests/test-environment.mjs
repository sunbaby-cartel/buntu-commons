const url = process.env.TEST_DATABASE_URL;
if (
  !url ||
  !new URL(url).pathname.endsWith("_test") ||
  !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname) ||
  process.env.ALLOW_TEST_DB_RESET !== "true"
)
  throw new Error(
    "Refusing integration test: explicit local disposable TEST_DATABASE_URL ending _test and ALLOW_TEST_DB_RESET=true required",
  );
process.env.DATABASE_URL = url;
process.env.DEMO_PASSWORD ??= "Learning-test-only!42";
