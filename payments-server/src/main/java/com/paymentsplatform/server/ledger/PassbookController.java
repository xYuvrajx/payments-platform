package com.paymentsplatform.server.ledger;

import com.paymentsplatform.server.account.Account;
import com.paymentsplatform.server.account.AccountRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
public class PassbookController {

    private static final int PASSBOOK_SIZE = 50;

    private final AccountRepository accounts;
    private final LedgerRepository ledger;

    public PassbookController(AccountRepository accounts, LedgerRepository ledger) {
        this.accounts = accounts;
        this.ledger = ledger;
    }

    @GetMapping("/api/passbook")
    ResponseEntity<List<PassbookEntry>> passbook(@AuthenticationPrincipal Jwt jwt) {
        Account wallet = accounts.findByUserId(Long.valueOf(jwt.getSubject()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Only customers have a passbook"));
        List<PassbookEntry> response = ledger.findPassbook(wallet.id(), PASSBOOK_SIZE);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }
}
