package com.paymentsplatform.server.outbox;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
public class OutboxWriter {

    private final OutboxRepository outbox;
    private final JsonMapper jsonMapper;

    public OutboxWriter(OutboxRepository outbox, JsonMapper jsonMapper) {
        this.outbox = outbox;
        this.jsonMapper = jsonMapper;
    }

    // MANDATORY: the event commits or rolls back together with the change it announces
    @Transactional(propagation = Propagation.MANDATORY)
    public void write(Long merchantId, String type, Object data) {
        outbox.add(merchantId, type, jsonMapper.writeValueAsString(data));
    }
}
