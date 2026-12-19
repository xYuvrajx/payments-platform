package com.paymentsplatform.server;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.util.Map;

// Named, labelled temp, and on tmpfs, so a run leaves no unnamed containers or volumes behind
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfig {

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        PostgreSQLContainer container = new PostgreSQLContainer("postgres:18");
        container.withCreateContainerCmdModifier(cmd -> cmd.withName("payments-platform-test-postgres"));
        container.withLabel("temp", "true");
        container.withTmpFs(Map.of("/var/lib/postgresql", "rw"));
        return container;
    }

    // The image declares three volumes; tmpfs on each stops Docker making unnamed ones
    @Bean
    @ServiceConnection
    KafkaContainer kafka() {
        KafkaContainer container = new KafkaContainer("apache/kafka:4.3.1");
        container.withCreateContainerCmdModifier(cmd -> cmd.withName("payments-platform-test-kafka"));
        container.withLabel("temp", "true");
        container.withTmpFs(Map.of("/var/lib/kafka/data", "rw", "/etc/kafka/secrets", "rw", "/mnt/shared/config", "rw"));
        return container;
    }

    @Bean
    @ServiceConnection(name = "redis")
    GenericContainer<?> redis() {
        GenericContainer<?> container = new GenericContainer<>("redis:8").withExposedPorts(6379);
        container.withCreateContainerCmdModifier(cmd -> cmd.withName("payments-platform-test-redis"));
        container.withLabel("temp", "true");
        container.withTmpFs(Map.of("/data", "rw"));
        return container;
    }
}
