export interface Stat { value: string; label: string; }
export interface Link { label: string; url: string; }

export interface Region {
  key: string;
  name: string;
  color: string;
  chapter: string;
  role: string;
  title: string;
  subtitle: string;
  tag: string;
  summary: string | null;
  problem: string | null;
  approach: string[];
  technologies: string[];
  stats: Stat[];
  note: string | null;
  image: string | null;
  links: Link[];
}

export interface Profile {
  name: string;
  headline: string;
  location: string;
  heroLead: string;
  mindLead: string;
  email: string;
  linkedin: string;
  github: string;
  researchgate: string | null;
  portrait: string;
  cvUrl: string | null;
}

export interface ResearchItem { period: string; title: string; org: string; summary: string; regions: string[]; url: string | null; }
export interface Education { school: string; program: string; period: string; detail: string; }
export interface Project { name: string; period: string; stack: string; summary: string; url: string | null; linkLabel: string | null; }
export interface Photo { src: string; thumb: string; caption: string; alt: string; size?: 'wide' | 'tall' | 'long' | null; }
export interface MemoryEvent { name: string; place: string; year: string | null; region: string | null; photos: Photo[]; }
export interface SkillGroup { name: string; items: string[]; }

export interface Portfolio {
  profile: Profile;
  regions: Region[];
  story: string[];
  research: ResearchItem[];
  education: Education[];
  projects: Project[];
  memories: MemoryEvent[];
  skills: SkillGroup[];
  certifications: Link[];
  beyondResearch: string[];
}

export interface ContactRequest { name: string; email: string; message: string; website: string; }
