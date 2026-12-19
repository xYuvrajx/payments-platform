package com.paymentsplatform.server.common;

import org.postgresql.util.PSQLException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    // Postgres can't store a NUL character (U+0000): 22021 is its error for text, 22P05 for jsonb
    private static final Set<String> NUL_CHARACTER = Set.of("22021", "22P05");

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Map<String, String> errors = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(e -> {
            // A blank value also breaks @Size or @Pattern, and their order is random: keep "must not be blank"
            boolean blank = "NotBlank".equals(e.getCode());
            if (blank || !errors.containsKey(e.getField())) errors.put(e.getField(), e.getDefaultMessage());
        });
        ex.getBody().setProperty("errors", errors);
        return super.handleMethodArgumentNotValid(ex, headers, status, request);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail handleDataIntegrity(DataIntegrityViolationException ex) {
        String constraint = null;
        if (ex.getMostSpecificCause() instanceof PSQLException psql && psql.getServerErrorMessage() != null) constraint = psql.getServerErrorMessage().getConstraint();

        if ("uq_users_email".equals(constraint)) return conflict("email", "This email is already registered");
        if ("uq_accounts_upi_id".equals(constraint)) return conflict("upiHandle", "This UPI ID is taken");

        boolean nulCharacter = ex.getMostSpecificCause() instanceof PSQLException psql && NUL_CHARACTER.contains(psql.getSQLState());
        if (nulCharacter) return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Text can't contain the NUL character (\\u0000)");

        return handleUnexpected(ex);
    }

    // Named like a validation error's field, so a form can show it under the input it's about
    private static ProblemDetail conflict(String field, String message) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, message);
        problem.setProperty("errors", Map.of(field, message));
        return problem;
    }

    @ExceptionHandler(Exception.class)
    ProblemDetail handleUnexpected(Exception ex) {
        log.error("Unexpected error", ex);
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong");
    }
}
