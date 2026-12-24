package com.paymentsplatform.server.auth;

import com.paymentsplatform.server.account.Account;
import com.paymentsplatform.server.account.AccountRepository;
import com.paymentsplatform.server.auth.AuthDto.CustomerSignupRequest;
import com.paymentsplatform.server.auth.AuthDto.LoginRequest;
import com.paymentsplatform.server.auth.AuthDto.MeResponse;
import com.paymentsplatform.server.auth.AuthDto.MerchantSignupRequest;
import com.paymentsplatform.server.auth.User.Role;
import com.paymentsplatform.server.merchant.Merchant;
import com.paymentsplatform.server.merchant.MerchantRepository;
import com.paymentsplatform.server.ratelimit.RateLimiter;
import com.paymentsplatform.server.webhook.WebhookService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.Optional;

@Service
public class AuthService {

    private final UserRepository users;
    private final MerchantRepository merchants;
    private final AccountRepository accounts;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RateLimiter rateLimiter;
    private final String dummyHash;

    public AuthService(UserRepository users, MerchantRepository merchants, AccountRepository accounts, PasswordEncoder passwordEncoder, JwtService jwtService, RateLimiter rateLimiter) {
        this.users = users;
        this.merchants = merchants;
        this.accounts = accounts;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.rateLimiter = rateLimiter;
        this.dummyHash = passwordEncoder.encode("not-a-real-password");
    }

    @Transactional
    public String signUpCustomer(CustomerSignupRequest request) {
        String email = request.email().toLowerCase();
        if (tooLongForBcrypt(request.password())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password is too long");

        Long userId = users.create(email, passwordEncoder.encode(request.password()), request.name(), Role.CUSTOMER, passwordEncoder.encode(request.pin()));
        accounts.createForUser(userId, request.upiHandle() + "@pay");

        return jwtService.createToken(userId);
    }

    @Transactional
    public String signUpMerchant(MerchantSignupRequest request) {
        String email = request.email().toLowerCase();
        if (tooLongForBcrypt(request.password())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password is too long");

        Long userId = users.create(email, passwordEncoder.encode(request.password()), request.name(), Role.MERCHANT, null);
        Long merchantId = merchants.create(userId, request.businessName(), WebhookService.newSecret());
        accounts.createForMerchant(merchantId, request.upiHandle() + "@pay");

        return jwtService.createToken(userId);
    }

    // don't reveal which emails are registered
    public String login(LoginRequest request) {
        String email = request.email().toLowerCase();
        rateLimiter.checkLogin(email);
        Optional<User> found = users.findByEmail(email);

        // an unknown email takes as long as a wrong password
        String hash = found.map(User::passwordHash).orElse(dummyHash);
        boolean passwordMatches = !tooLongForBcrypt(request.password()) && passwordEncoder.matches(request.password(), hash);
        if (found.isEmpty() || !passwordMatches) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Wrong email or password");

        User user = found.get();
        return jwtService.createToken(user.id());
    }

    public MeResponse me(Long userId) {
        User user = users.findById(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account no longer exists"));

        if (user.role() == Role.CUSTOMER) {
            Account account = accounts.findByUserId(userId).orElseThrow();
            return new MeResponse(user.id(), user.email(), user.name(), user.role(), account.upiId(), account.balancePaise(), null, user.demo());
        }

        Merchant merchant = merchants.findByOwnerUserId(userId).orElseThrow();
        Account account = accounts.findByMerchantId(merchant.id()).orElseThrow();
        return new MeResponse(user.id(), user.email(), user.name(), user.role(), account.upiId(), account.balancePaise(), merchant.name(), user.demo());
    }

    // BCrypt limit is 72 bytes, not chars
    private boolean tooLongForBcrypt(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length > 72;
    }
}
