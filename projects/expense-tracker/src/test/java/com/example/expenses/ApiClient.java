package com.example.expenses;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** Calls the API as one signed-in user, so that the tests read like a story. */
public class ApiClient {

    private final MockMvcTester mvc;
    private final String token;

    private ApiClient(MockMvcTester mvc, String token) {
        this.mvc = mvc;
        this.token = token;
    }

    /** Every test uses its own email, so tests that share one database do not see each other's rows. */
    public static ApiClient registerAndLogin(MockMvcTester mvc, String email) {
        String body = """
                {"email": "%s", "password": "correct horse battery"}
                """.formatted(email);
        assertThat(mvc.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(body))
                .hasStatus(201);
        MvcTestResult login =
                mvc.post().uri("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body).exchange();
        assertThat(login).hasStatusOk();
        return new ApiClient(mvc, read(login, "$.token"));
    }

    public MvcTestResult get(String uri) {
        return send(HttpMethod.GET, uri, "");
    }

    public MvcTestResult post(String uri, String json) {
        return send(HttpMethod.POST, uri, json);
    }

    public MvcTestResult put(String uri, String json) {
        return send(HttpMethod.PUT, uri, json);
    }

    public MvcTestResult delete(String uri) {
        return send(HttpMethod.DELETE, uri, "");
    }

    public int createCategory(String name) {
        MvcTestResult result = post("/api/categories", """
                {"name": "%s"}
                """.formatted(name));
        assertThat(result).hasStatus(201);
        return read(result, "$.id");
    }

    public int createExpense(String spentOn, String note, long amount, Integer categoryId) {
        MvcTestResult result = post("/api/expenses", """
                {"spentOn": "%s", "note": "%s", "amount": %d, "categoryId": %s}
                """.formatted(spentOn, note, amount, categoryId));
        assertThat(result).hasStatus(201);
        return read(result, "$.id");
    }

    private MvcTestResult send(HttpMethod method, String uri, String json) {
        return mvc.method(method).uri(uri)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json)
                .exchange();
    }

    private static <T> T read(MvcTestResult result, String path) {
        return JsonPath.read(new String(result.getResponse().getContentAsByteArray()), path);
    }
}
