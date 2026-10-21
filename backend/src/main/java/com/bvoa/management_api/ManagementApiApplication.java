package com.bvoa.management_api;

import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

@SpringBootApplication(scanBasePackages = "com.bvoa")
@EntityScan(basePackages = "com.bvoa.facilitymanagement.models")
@EnableJpaRepositories(basePackages = "com.bvoa.facilitymanagement.repositories")
public class ManagementApiApplication {

	public static void main(String[] args) {
		SpringApplication.run(ManagementApiApplication.class, args);
	}

}
