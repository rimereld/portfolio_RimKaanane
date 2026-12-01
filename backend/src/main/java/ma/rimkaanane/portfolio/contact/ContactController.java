package ma.rimkaanane.portfolio.contact;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class ContactController {

    private static final Logger log = LoggerFactory.getLogger(ContactController.class);

    private final ContactMessageRepository repository;
    private final String adminToken;

    public ContactController(ContactMessageRepository repository, @Value("${app.admin-token:}") String adminToken) {
        this.repository = repository;
        this.adminToken = adminToken;
    }

    @PostMapping("/contact")
    public ResponseEntity<Map<String, String>> send(@Valid @RequestBody ContactRequest req) {
        if (req.website() != null && !req.website().isBlank()) {
            // Bot filled the honeypot: pretend it worked, store nothing.
            return ResponseEntity.status(HttpStatus.ACCEPTED).body(Map.of("status", "received"));
        }
        ContactMessage saved = repository.save(new ContactMessage(req.name().trim(), req.email().trim(), req.message().trim()));
        log.info("New contact message #{} from {}", saved.getId(), saved.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("status", "received"));
    }

    /** Read your inbox: GET /api/admin/messages with header X-Admin-Token. Disabled unless APP_ADMIN_TOKEN is set. */
    @GetMapping("/admin/messages")
    public ResponseEntity<List<ContactMessage>> inbox(@RequestHeader(value = "X-Admin-Token", required = false) String token) {
        if (adminToken.isBlank()) {
            return ResponseEntity.notFound().build();
        }
        if (!adminToken.equals(token)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(repository.findAllByOrderByCreatedAtDesc());
    }
}
