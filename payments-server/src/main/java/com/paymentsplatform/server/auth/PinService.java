package com.paymentsplatform.server.auth;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;

@Service
public class PinService {

    private static final int MAX_WRONG_TRIES = 5;

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;

    public PinService(UserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    // A wrong PIN must still count, so this commits even when it throws.
    // The row lock makes parallel guesses wait their turn instead of all checking at once.
    @Transactional(noRollbackFor = ResponseStatusException.class)
    public void verify(Long userId, String pin) {
        User user = users.lockById(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account no longer exists"));
        if (user.pinHash() == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only customers have a PIN");

        boolean locked = user.pinLockedUntil() != null && user.pinLockedUntil().isAfter(Instant.now());
        if (locked) throw new ResponseStatusException(HttpStatus.LOCKED, "Too many wrong PINs: try again in " + minutesUntil(user.pinLockedUntil()));

        if (passwordEncoder.matches(pin, user.pinHash())) {
            users.resetPinAttempts(userId);
            return;
        }

        int wrongTries = user.failedPinAttempts() + 1;
        if (wrongTries >= MAX_WRONG_TRIES) {
            users.lockPin(userId);
            throw new ResponseStatusException(HttpStatus.LOCKED, "Too many wrong PINs: locked for 15 minutes");
        }

        users.recordWrongPin(userId, wrongTries);
        int triesLeft = MAX_WRONG_TRIES - wrongTries;
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Wrong PIN: " + triesLeft + (triesLeft == 1 ? " try left" : " tries left"));
    }

    // Rounded up, so the last minute shows as "1 minute", not "0 minutes"
    private static String minutesUntil(Instant time) {
        long minutes = Duration.between(Instant.now(), time).toMinutes() + 1;
        return minutes == 1 ? "1 minute" : minutes + " minutes";
    }
}
