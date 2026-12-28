package com.example.expenses.category;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

import com.example.expenses.ApiClient;
import com.example.expenses.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class CategoryMergeRollbackTest {

    @Autowired
    private MockMvcTester mvc;

    // The real repository, except that we can make one of its methods fail.
    @MockitoSpyBean
    private CategoryRepository categories;

    @Test
    void keepsTheExpensesWhereTheyWereWhenTheMergeFailsHalfway() {
        ApiClient lan = ApiClient.registerAndLogin(mvc, "rollback@example.com");
        int coffee = lan.createCategory("Coffee");
        int food = lan.createCategory("Food");
        int id = lan.createExpense("2026-10-20", "Ca phe sua da", 29_000, coffee);
        // Step 1 (move the expenses) works, step 2 (delete the category) breaks.
        doThrow(new IllegalStateException("the power went out")).when(categories).delete(any());

        assertThat(lan.post("/api/categories/" + coffee + "/merge-into/" + food, "")).hasStatus(500);

        assertThat(lan.get("/api/expenses/" + id)).bodyJson().extractingPath("$.category.name").isEqualTo("Coffee");
        assertThat(lan.get("/api/categories")).bodyJson().extractingPath("$[*].name").asArray()
                .containsExactly("Coffee", "Food");
    }
}
