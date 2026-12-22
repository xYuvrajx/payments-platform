package com.paymentsplatform.server.auth;

import com.paymentsplatform.server.auth.User.Role;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public class UserRepository {

    private final JdbcClient jdbc;

    public UserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Long create(String email, String passwordHash, String name, Role role, String pinHash) {
        return jdbc.sql("""
                        INSERT INTO users (email, password_hash, name, role, pin_hash)
                        VALUES (?, ?, ?, ?, ?)
                        RETURNING id
                        """)
                .params(email, passwordHash, name, role.name(), pinHash)
                .query(Long.class)
                .single();
    }

    // 'no login' is not a bcrypt hash, so the account ends with its first token
    public Long createDemoCustomer(String email, String name, String pinHash) {
        return jdbc.sql("""
                        INSERT INTO users (email, password_hash, name, role, pin_hash, demo)
                        VALUES (?, 'no login', ?, 'CUSTOMER', ?, true)
                        RETURNING id
                        """)
                .params(email, name, pinHash)
                .query(Long.class)
                .single();
    }

    public Optional<User> findById(Long id) {
        return jdbc.sql("SELECT * FROM users WHERE id = ?").param(id).query(User.class).optional();
    }

    public Optional<User> findByEmail(String email) {
        return jdbc.sql("SELECT * FROM users WHERE email = ?").param(email).query(User.class).optional();
    }

    public Optional<User> lockById(Long id) {
        return jdbc.sql("SELECT * FROM users WHERE id = ? FOR UPDATE").param(id).query(User.class).optional();
    }

    public void recordWrongPin(Long id, int failedPinAttempts) {
        jdbc.sql("UPDATE users SET failed_pin_attempts = ? WHERE id = ?").params(failedPinAttempts, id).update();
    }

    public void lockPin(Long id) {
        jdbc.sql("UPDATE users SET failed_pin_attempts = 0, pin_locked_until = now() + interval '15 minutes' WHERE id = ?").param(id).update();
    }

    public void resetPinAttempts(Long id) {
        jdbc.sql("UPDATE users SET failed_pin_attempts = 0, pin_locked_until = NULL WHERE id = ?").param(id).update();
    }
}
