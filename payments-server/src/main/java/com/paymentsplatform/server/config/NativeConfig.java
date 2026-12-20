package com.paymentsplatform.server.config;

import com.paymentsplatform.server.account.Account;
import com.paymentsplatform.server.auth.User;
import com.paymentsplatform.server.idempotency.IdempotencyRepository.SavedRequest;
import com.paymentsplatform.server.ledger.PassbookEntry;
import com.paymentsplatform.server.merchant.ApiKey;
import com.paymentsplatform.server.merchant.Merchant;
import com.paymentsplatform.server.outbox.EventMessage;
import com.paymentsplatform.server.outbox.OutboxEvent;
import com.paymentsplatform.server.payment.PaymentDto.PaymentEventData;
import com.paymentsplatform.server.payment.PaymentRequest;
import com.paymentsplatform.server.webhook.DeliveryRepository.DueDelivery;
import com.paymentsplatform.server.webhook.WebhookDelivery;
import com.paymentsplatform.server.webhook.WebhookSender.WebhookBody;
import org.springframework.aot.hint.RuntimeHints;
import org.springframework.aot.hint.RuntimeHintsRegistrar;
import org.springframework.aot.hint.annotation.RegisterReflectionForBinding;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.ImportRuntimeHints;

// the native build can't find these on its own
@Configuration(proxyBeanMethods = false)
@RegisterReflectionForBinding({
        Account.class, ApiKey.class, Merchant.class, User.class, PaymentRequest.class, PassbookEntry.class, OutboxEvent.class,
        WebhookDelivery.class, DueDelivery.class, SavedRequest.class, EventMessage.class, PaymentEventData.class, WebhookBody.class
})
@ImportRuntimeHints(NativeConfig.LuaScript.class)
public class NativeConfig {

    static class LuaScript implements RuntimeHintsRegistrar {

        @Override
        public void registerHints(RuntimeHints hints, ClassLoader classLoader) {
            hints.resources().registerPattern("ratelimit/token_bucket.lua");
        }
    }
}
