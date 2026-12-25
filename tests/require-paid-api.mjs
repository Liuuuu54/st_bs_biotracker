// Do not inherit approval from environment variables or a previous test run.
if (process.argv[2] !== '--allow-paid-api') {
  console.error('Blocked paid API test before loading host settings. Explicit opt-in required: --allow-paid-api');
  process.exit(2);
}
process.argv.splice(2, 1);
