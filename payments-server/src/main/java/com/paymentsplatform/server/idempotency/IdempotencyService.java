package com.paymentsplatform.server.idempotency;

import com.paymentsplatform.server.common.Sha256;
import com.paymentsplatform.server.idempotency.IdempotencyRepository.SavedRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

import java.util.Optional;

@Service
public class IdempotencyService {

    private final IdempotencyRepository keys;
    private final JsonMapper jsonMapper;

    public IdempotencyService(IdempotencyRepository keys, JsonMapper jsonMapper) {
        this.keys = keys;
        this.jsonMapper = jsonMapper;
    }

    // Runs inside the money move's transaction, so the key and the money commit or roll back together.
    // Empty means "new request, go ahead"; otherwise it's the response the first request got.
    @Transactional(propagation = Propagation.MANDATORY)
    public <T> Optional<T> claim(String owner, String key, String request, Class<T> responseType) {
        if (key.isBlank() || key.length() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idempotency-Key must be 1 to 100 characters");

        String requestHash = Sha256.hex(request);
        if (keys.claim(owner, key, requestHash)) return Optional.empty();

        SavedRequest saved = keys.find(owner, key);
        if (!saved.requestHash().equals(requestHash)) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "This Idempotency-Key was already used for a different request");

        return Optional.of(jsonMapper.readValue(saved.responseBody(), responseType));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void saveResponse(String owner, String key, Object response) {
        keys.saveResponse(owner, key, jsonMapper.writeValueAsString(response));
    }
}
