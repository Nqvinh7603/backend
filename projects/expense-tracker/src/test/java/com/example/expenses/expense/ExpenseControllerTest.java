package com.example.expenses.expense;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

import java.time.LocalDate;

import com.example.expenses.auth.SecurityConfig;
import com.example.expenses.common.NotFoundException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

// Only the web layer: this controller, the exception handler and the security rules. No service, no database.
@WebMvcTest(ExpenseController.class)
@Import(SecurityConfig.class)
class ExpenseControllerTest {

    @Autowired
    private MockMvcTester mvc;

    @MockitoBean
    private ExpenseService expenseService;

    // The security rules need one to start. The tests never decode a real token: jwt() puts the user in directly.
    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void createsAnExpense() {
        when(expenseService.create(eq(1L), any()))
                .thenReturn(new ExpenseResponse(7L, LocalDate.of(2026, 12, 20), "Pho bo", 45_000, null));

        assertThat(mvc.post().uri("/api/expenses").with(user(1))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}
                        """))
                .hasStatus(HttpStatus.CREATED)
                .hasHeader(HttpHeaders.LOCATION, "/api/expenses/7")
                .bodyJson().isLenientlyEqualTo("""
                        {"id": 7, "spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}
                        """);
    }

    @Test
    void listsEveryInvalidField() {
        assertThat(mvc.post().uri("/api/expenses").with(user(1))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"spentOn": "2026-12-20", "note": " ", "amount": -5}
                        """))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson().extractingPath("$.errors[*].field").asArray()
                .containsExactlyInAnyOrder("note", "amount");

        verifyNoInteractions(expenseService);
    }

    @Test
    void answers404WhenTheExpenseDoesNotExist() {
        when(expenseService.get(1L, 99L)).thenThrow(new NotFoundException("Expense 99 not found"));

        assertThat(mvc.get().uri("/api/expenses/99").with(user(1)))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.detail").isEqualTo("Expense 99 not found");
    }

    @Test
    void answers401WithoutAToken() {
        assertThat(mvc.get().uri("/api/expenses")).hasStatus(HttpStatus.UNAUTHORIZED);

        verifyNoInteractions(expenseService);
    }

    private RequestPostProcessor user(long id) {
        return jwt().jwt(token -> token.subject(Long.toString(id)));
    }
}
