package com.example.expenses;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

// The whole app with a real PostgreSQL. Only the network between client and server is missing.
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ExpenseFlowTest {

    @Autowired
    private MockMvcTester mvc;

    @Test
    void createsUpdatesListsAndDeletesAnExpense() {
        ApiClient lan = ApiClient.registerAndLogin(mvc, "flow@example.com");
        int food = lan.createCategory("Food");
        int id = lan.createExpense("2026-10-20", "Pho bo", 45_000, food);
        lan.createExpense("2026-09-30", "Bus ticket", 7_000, null);

        assertThat(lan.get("/api/expenses?month=2026-10")).hasStatusOk()
                .bodyJson().isLenientlyEqualTo("""
                        {
                          "items": [{"note": "Pho bo", "amount": 45000, "category": {"name": "Food"}}],
                          "page": 0, "totalItems": 1, "totalPages": 1
                        }
                        """);

        assertThat(lan.put("/api/expenses/" + id, """
                {"spentOn": "2026-10-20", "note": "Pho bo, large", "amount": 60000}
                """)).hasStatusOk();
        assertThat(lan.get("/api/expenses/" + id)).hasStatusOk()
                .bodyJson().isLenientlyEqualTo("""
                        {"note": "Pho bo, large", "amount": 60000, "category": null}
                        """);

        assertThat(lan.delete("/api/expenses/" + id)).hasStatus(204);
        assertThat(lan.get("/api/expenses/" + id)).hasStatus(404);
    }

    @Test
    void hidesTheRowsOfOnePersonFromEveryoneElse() {
        ApiClient lan = ApiClient.registerAndLogin(mvc, "owner@example.com");
        ApiClient minh = ApiClient.registerAndLogin(mvc, "stranger@example.com");
        int food = lan.createCategory("Food");
        int drinks = minh.createCategory("Drinks");
        int id = lan.createExpense("2026-10-20", "Pho bo", 45_000, food);
        String change = """
                {"spentOn": "2026-10-20", "note": "Mine now", "amount": 1}
                """;

        assertThat(minh.get("/api/expenses/" + id)).hasStatus(404);
        assertThat(minh.put("/api/expenses/" + id, change)).hasStatus(404);
        assertThat(minh.delete("/api/expenses/" + id)).hasStatus(404);
        assertThat(minh.post("/api/categories/" + food + "/merge-into/" + drinks, "")).hasStatus(404);
        assertThat(minh.get("/api/expenses")).bodyJson().extractingPath("$.totalItems").isEqualTo(0);
        assertThat(minh.get("/api/reports/monthly?month=2026-10")).bodyJson().extractingPath("$.total").isEqualTo(0);

        assertThat(lan.get("/api/expenses/" + id)).hasStatusOk()
                .bodyJson().extractingPath("$.note").isEqualTo("Pho bo");
    }

    @Test
    void addsUpAMonthPerCategory() {
        ApiClient lan = ApiClient.registerAndLogin(mvc, "report@example.com");
        int food = lan.createCategory("Food");
        lan.createExpense("2026-10-01", "Pho bo", 45_000, food);
        lan.createExpense("2026-10-31", "Banh mi", 25_000, food);
        lan.createExpense("2026-10-15", "Parking", 5_000, null);
        lan.createExpense("2026-09-30", "Last month", 999_000, food);

        assertThat(lan.get("/api/reports/monthly?month=2026-10")).hasStatusOk()
                .bodyJson().isLenientlyEqualTo("""
                        {
                          "month": "2026-10", "total": 75000,
                          "categories": [
                            {"name": "Food", "total": 70000},
                            {"name": null, "total": 5000}
                          ]
                        }
                        """);
    }

    @Test
    void mergesOneCategoryIntoAnother() {
        ApiClient lan = ApiClient.registerAndLogin(mvc, "merge@example.com");
        int coffee = lan.createCategory("Coffee");
        int food = lan.createCategory("Food");
        int id = lan.createExpense("2026-10-20", "Ca phe sua da", 29_000, coffee);

        assertThat(lan.post("/api/categories/" + coffee + "/merge-into/" + food, "")).hasStatusOk()
                .bodyJson().extractingPath("$.movedExpenses").isEqualTo(1);

        assertThat(lan.get("/api/expenses/" + id)).bodyJson().extractingPath("$.category.name").isEqualTo("Food");
        assertThat(lan.get("/api/categories")).bodyJson().extractingPath("$[*].name").asArray()
                .containsExactly("Food");
    }

    @Test
    void refusesASecondAccountWithTheSameEmail() {
        ApiClient.registerAndLogin(mvc, "twice@example.com");

        assertThat(mvc.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content("""
                {"email": "TWICE@example.com", "password": "another password"}
                """)).hasStatus(409);
    }

    @Test
    void refusesAWrongPassword() {
        ApiClient.registerAndLogin(mvc, "wrong@example.com");

        assertThat(mvc.post().uri("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("""
                {"email": "wrong@example.com", "password": "not my password"}
                """)).hasStatus(401);
    }
}
