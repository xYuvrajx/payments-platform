package com.paymentsplatform.server.payment;

import com.paymentsplatform.server.merchant.ApiKey;
import com.paymentsplatform.server.payment.PaymentDto.CreatePaymentRequest;
import com.paymentsplatform.server.payment.PaymentDto.PaymentRequestResponse;
import com.paymentsplatform.server.payment.PaymentDto.RefundRequest;
import com.paymentsplatform.server.payment.PaymentDto.RefundResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

// /v1 is for the merchant's server (API key); /api/merchant is for merchant staff in the dashboard (JWT)
@RestController
public class MerchantPaymentController {

    private final PaymentService paymentService;

    public MerchantPaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping("/v1/payment-requests")
    ResponseEntity<PaymentRequestResponse> create(@AuthenticationPrincipal ApiKey apiKey, @RequestHeader("Idempotency-Key") String idempotencyKey, @Valid @RequestBody CreatePaymentRequest request) {
        PaymentRequestResponse response = paymentService.create(apiKey.merchantId(), idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/v1/payment-requests/{id}")
    ResponseEntity<PaymentRequestResponse> find(@AuthenticationPrincipal ApiKey apiKey, @PathVariable Long id) {
        PaymentRequestResponse response = paymentService.find(apiKey.merchantId(), id);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PostMapping("/v1/payment-requests/{id}/refunds")
    ResponseEntity<RefundResponse> refund(@AuthenticationPrincipal ApiKey apiKey, @PathVariable Long id, @RequestHeader("Idempotency-Key") String idempotencyKey, @Valid @RequestBody RefundRequest request) {
        RefundResponse response = paymentService.refund(apiKey.merchantId(), id, idempotencyKey, request.amountPaise());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/api/merchant/payment-links")
    ResponseEntity<PaymentRequestResponse> createFromDashboard(@AuthenticationPrincipal Jwt jwt, @RequestHeader("Idempotency-Key") String idempotencyKey, @Valid @RequestBody CreatePaymentRequest request) {
        Long merchantId = paymentService.merchantIdOf(Long.valueOf(jwt.getSubject()));
        PaymentRequestResponse response = paymentService.create(merchantId, idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/api/merchant/payments")
    ResponseEntity<List<PaymentRequestResponse>> list(@AuthenticationPrincipal Jwt jwt) {
        Long merchantId = paymentService.merchantIdOf(Long.valueOf(jwt.getSubject()));
        List<PaymentRequestResponse> response = paymentService.listForMerchant(merchantId);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PostMapping("/api/merchant/payments/{id}/refunds")
    ResponseEntity<RefundResponse> refundFromDashboard(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @RequestHeader("Idempotency-Key") String idempotencyKey, @Valid @RequestBody RefundRequest request) {
        Long merchantId = paymentService.merchantIdOf(Long.valueOf(jwt.getSubject()));
        RefundResponse response = paymentService.refund(merchantId, id, idempotencyKey, request.amountPaise());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
