# Native release checks

Use the exact Linux binary built by CI in an isolated environment matching the target VM. Use disposable PostgreSQL, Kafka and Redis instances and a local webhook receiver.

- Check that the binary listens on port 8092 by default and on the selected port when restarted with a different SERVER_PORT. Check that the deployment proxy and installer health check both use the service's configured port.
- Start with an empty database. Verify the expected Flyway version and successful customer and merchant sign-up in separate browser profiles. Start a demo account and approve one of its requests. A 401 on an unauthenticated route alone does not exercise JDBC record mapping.
- Fund a test wallet, repeat the same request with the same idempotency key and verify the transaction ID and balance are unchanged. Check the passbook.
- Configure the test webhook, approve a merchant payment and issue a partial refund. Verify both events reach the receiver and the delivery log shows the correct order.
- With the test broker unavailable, approve another payment. Verify it settles once and its outbox event stays unsent. Restore the broker and verify the relay publishes the pending event and the webhook arrives without another payment.
- Verify a request consumes Redis tokens and an exhausted bucket yields 429 with Retry-After. A successful ordinary request alone cannot distinguish a working Lua script from fail-open behavior.
- Confirm only a verified main build can deploy. A manual run on another ref should skip deployment.
