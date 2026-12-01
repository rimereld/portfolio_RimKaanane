package ma.rimkaanane.portfolio.model;

import java.util.List;

/** Everything the front end needs to render the portfolio, loaded from portfolio.json. */
public record Portfolio(
        Profile profile,
        List<Region> regions,
        /** Order in which scrolling tells the story, one region per chapter. */
        List<String> story,
        List<ResearchItem> research,
        List<Education> education,
        List<Project> projects,
        List<MemoryEvent> memories,
        List<SkillGroup> skills,
        List<Link> certifications,
        List<String> beyondResearch) {

    public record Profile(
            String name,
            String headline,
            String location,
            String heroLead,
            String mindLead,
            String email,
            String linkedin,
            String github,
            String researchgate,
            String portrait,
            String cvUrl) {}

    /** One brain region and the piece of work that "lives" there. */
    public record Region(
            String key,
            String name,
            String color,
            String chapter,
            String role,
            String title,
            String subtitle,
            String tag,
            String summary,
            String problem,
            List<String> approach,
            List<String> technologies,
            List<Stat> stats,
            String note,
            String image,
            List<Link> links) {}

    public record Stat(String value, String label) {}

    public record Link(String label, String url) {}

    public record ResearchItem(String period, String title, String org, String summary, List<String> regions, String url) {}

    public record Education(String school, String program, String period, String detail) {}

    public record Project(String name, String period, String stack, String summary, String url, String linkLabel) {}

    public record SkillGroup(String name, List<String> items) {}

    /** A photo album from one event; `region` links it to a brain chapter (optional). */
    public record MemoryEvent(String name, String place, String year, String region, List<Photo> photos) {}

    /** size: "wide" (2×2), "tall" (1×2), "long" (2×1) or null for a normal tile. */
    public record Photo(String src, String thumb, String caption, String alt, String size) {}
}
