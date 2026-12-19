package com.paymentsplatform.server.transfer;

import com.paymentsplatform.server.auth.PinService;
import com.paymentsplatform.server.transfer.TransferDto.AddMoneyRequest;
import com.paymentsplatform.server.transfer.TransferDto.AddMoneyResponse;
import com.paymentsplatform.server.transfer.TransferDto.RecipientResponse;
import com.paymentsplatform.server.transfer.TransferDto.SendMoneyRequest;
import com.paymentsplatform.server.transfer.TransferDto.TransferResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class TransferController {

    private final TransferService transferService;
    private final PinService pinService;

    public TransferController(TransferService transferService, PinService pinService) {
        this.transferService = transferService;
        this.pinService = pinService;
    }

    @PostMapping("/wallet/add-money")
    ResponseEntity<AddMoneyResponse> addMoney(@AuthenticationPrincipal Jwt jwt, @RequestHeader("Idempotency-Key") String idempotencyKey, @Valid @RequestBody AddMoneyRequest request) {
        Long userId = Long.valueOf(jwt.getSubject());
        AddMoneyResponse response = transferService.addMoney(userId, idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/transfers")
    ResponseEntity<TransferResponse> send(@AuthenticationPrincipal Jwt jwt, @RequestHeader("Idempotency-Key") String idempotencyKey, @Valid @RequestBody SendMoneyRequest request) {
        Long userId = Long.valueOf(jwt.getSubject());
        pinService.verify(userId, request.pin());
        TransferResponse response = transferService.send(userId, idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/transfers/recipient")
    ResponseEntity<RecipientResponse> recipient(@AuthenticationPrincipal Jwt jwt, @RequestParam String upiId) {
        RecipientResponse response = transferService.findRecipient(Long.valueOf(jwt.getSubject()), upiId);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }
}
