package ma.rimkaanane.portfolio.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Sends single-segment deep links without a file extension (e.g. /temporal) to Angular's index.html.
 * /api/** and static files (anything with a dot, or deeper paths like /models/...) are untouched.
 */
@Controller
public class SpaController {

    @GetMapping("/{path:[^\\.]*}")
    public String forward() {
        return "forward:/index.html";
    }
}
