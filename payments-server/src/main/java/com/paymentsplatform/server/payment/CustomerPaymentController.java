package com.paymentsplatform.server.payment;

import com.paymentsplatform.server.auth.PinService;
import com.paymentsplatform.server.payment.PaymentDto.ApproveRequest;
import com.paymentsplatform.server.payment.PaymentDto.PayPageResponse;
import com.paymentsplatform.server.payment.PaymentDto.PaymentRequestResponse;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

// Requests sent to you, and the /pay/{token} page that both they and payment links open
@RestController
@RequestMapping("/api")
public class CustomerPaymentController {

    private final PaymentService paymentService;
    private final PinService pinService;

    public CustomerPaymentController(PaymentService paymentService, PinService pinService) {
        this.paymentService = paymentService;
        this.pinService = pinService;
    }

    @GetMapping("/payment-requests")
    ResponseEntity<List<PaymentRequestResponse>> listPending(@AuthenticationPrincipal Jwt jwt) {
        List<PaymentRequestResponse> response = paymentService.listPendingForCustomer(Long.valueOf(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @GetMapping("/pay/{token}")
    ResponseEntity<PayPageResponse> payPage(@AuthenticationPrincipal Jwt jwt, @PathVariable String token) {
        PayPageResponse response = paymentService.findForPayPage(Long.valueOf(jwt.getSubject()), token);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PostMapping("/pay/{token}/approve")
    ResponseEntity<PaymentRequestResponse> approve(@AuthenticationPrincipal Jwt jwt, @PathVariable String token, @RequestHeader("Idempotency-Key") String idempotencyKey, @Valid @RequestBody ApproveRequest request) {
        Long userId = Long.valueOf(jwt.getSubject());
        pinService.verify(userId, request.pin());
        PaymentRequestResponse response = paymentService.approveByToken(userId, token, idempotencyKey);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PostMapping("/pay/{token}/decline")
    ResponseEntity<PaymentRequestResponse> decline(@AuthenticationPrincipal Jwt jwt, @PathVariable String token) {
        PaymentRequestResponse response = paymentService.declineByToken(Long.valueOf(jwt.getSubject()), token);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }
}
