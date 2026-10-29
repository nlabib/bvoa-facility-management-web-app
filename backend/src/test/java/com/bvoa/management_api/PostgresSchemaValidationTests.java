package com.bvoa.management_api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Runs only in CI against a disposable PostgreSQL instance. Flyway applies the
 * migration history, then Hibernate validates the resulting schema.
 */
@EnabledIfEnvironmentVariable(named = "SCHEMA_VALIDATION_DB_URL", matches = ".+")
@SpringBootTest(properties = {
    "spring.datasource.url=${SCHEMA_VALIDATION_DB_URL}",
    "spring.datasource.username=${SCHEMA_VALIDATION_DB_USERNAME}",
    "spring.datasource.password=${SCHEMA_VALIDATION_DB_PASSWORD}",
    "spring.flyway.enabled=true",
    "spring.flyway.baseline-on-migrate=false",
    "spring.jpa.hibernate.ddl-auto=validate"
})
class PostgresSchemaValidationTests {

    @Test
    void mappingsMatchMigratedPostgresSchema() {
        // Context startup performs Hibernate's schema validation.
    }
}
