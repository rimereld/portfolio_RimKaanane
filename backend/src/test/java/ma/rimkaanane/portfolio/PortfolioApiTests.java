package ma.rimkaanane.portfolio;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:test")
@AutoConfigureMockMvc
class PortfolioApiTests {

    @Autowired MockMvc mvc;

    @Test
    void servesPortfolioWithSixRegions() throws Exception {
        mvc.perform(get("/api/portfolio"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.name").value("Rim Kaanane"))
                .andExpect(jsonPath("$.regions.length()").value(6));
    }

    @Test
    void unknownRegionIs404() throws Exception {
        mvc.perform(get("/api/regions/hypothalamus")).andExpect(status().isNotFound());
    }

    @Test
    void acceptsValidContactMessage() throws Exception {
        mvc.perform(post("/api/contact").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Ada\",\"email\":\"ada@example.com\",\"message\":\"Hello, I liked your EEG work.\"}"))
                .andExpect(status().isCreated());
    }

    @Test
    void rejectsInvalidContactMessageWithFieldErrors() throws Exception {
        mvc.perform(post("/api/contact").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"email\":\"nope\",\"message\":\"hi\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.email").exists())
                .andExpect(jsonPath("$.errors.name").exists());
    }

    @Test
    void inboxIsHiddenWithoutToken() throws Exception {
        mvc.perform(get("/api/admin/messages")).andExpect(status().isNotFound());
    }
}
