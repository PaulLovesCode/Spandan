try {
  process.loadEnvFile('.env')
} catch {
  // CI provides DATABASE_URL directly; a missing .env is not an error.
}
