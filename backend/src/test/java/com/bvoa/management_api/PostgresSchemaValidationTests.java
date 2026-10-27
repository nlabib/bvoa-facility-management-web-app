package com.bvoa.management_api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Runs only in CI after the Supabase migrations have been applied to its
 * disposable PostgreSQL instance. Hibernate validation detects drift between
 * the application mapping and the migration-controlled schema without letting
 * Hibernate change that schema.
 */
@EnabledIfEnvironmentVariable(named = "SCHEMA_VALIDATION_DB_URL", matches = ".+")
@SpringBootTest(properties = {
    "spring.datasource.url=${SCHEMA_VALIDATION_DB_URL}",
    "spring.datasource.username=${SCHEMA_VALIDATION_DB_USERNAME}",
    "spring.datasource.password=${SCHEMA_VALIDATION_DB_PASSWORD}",
    "spring.jpa.hibernate.ddl-auto=validate"
})
class PostgresSchemaValidationTests {

    @Test
    void mappingsMatchMigratedPostgresSchema() {
        // Context startup performs Hibernate's schema validation.
    }
}
