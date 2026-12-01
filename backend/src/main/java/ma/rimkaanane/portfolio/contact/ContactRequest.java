package ma.rimkaanane.portfolio.contact;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ContactRequest(
        @NotBlank(message = "Please tell me your name.") @Size(max = 100) String name,
        @NotBlank(message = "I need an email to reply to.") @Email(message = "That email doesn't look right.") @Size(max = 200) String email,
        @NotBlank(message = "The message is empty.") @Size(min = 10, max = 4000, message = "Write between 10 and 4000 characters.") String message,
        /** Honeypot: hidden in the form, so only bots fill it in. */
        String website) {}
