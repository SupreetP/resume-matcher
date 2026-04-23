import { Router, type IRouter } from "express";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import {
  AnalyzeJdBody,
  TailorResumeBody,
  ScoreResumeBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

const MODEL = "claude-sonnet-4-6";

function extractJson<T>(text: string): T {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("Model response did not contain JSON");
  }
  const json = candidate.slice(start, end + 1);
  return JSON.parse(json) as T;
}

async function callJsonModel<T>(
  systemPrompt: string,
  userPrompt: string,
): Promise<T> {
  const message = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 8192,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });
  const block = message.content[0];
  const text = block && block.type === "text" ? block.text : "";
  return extractJson<T>(text);
}

const ANALYZE_SYSTEM = `You are an expert technical recruiter and ATS specialist.
Extract structured insight from a job description with surgical precision.
Return ONLY valid JSON. No commentary. No markdown fences.`;

router.post("/analyze-jd", async (req, res) => {
  try {
    const { jobDescription } = AnalyzeJdBody.parse(req.body);

    const userPrompt = `Analyze this job description and return JSON with this exact shape:
{
  "roleTitle": string,
  "company": string (empty string if not stated),
  "seniority": "Intern" | "Junior" | "Mid" | "Senior" | "Staff" | "Principal" | "Lead" | "Manager" | "Director",
  "summary": string (2 sentences max, what the role really is),
  "hardSkills": string[] (12-20 items, normalized e.g. "Python", "Distributed Systems"),
  "softSkills": string[] (4-8 items),
  "technologies": string[] (specific tools/frameworks/cloud/db, no duplicates with hardSkills),
  "responsibilities": string[] (5-10 concise bullets, action verb first),
  "mustHaveKeywords": string[] (8-15 ATS-critical exact phrases that MUST appear, prefer multi-word),
  "niceToHaveKeywords": string[] (5-10 phrases),
  "domainSignals": string[] (industry/domain hints e.g. "fintech", "B2B SaaS", "regulated", "high-scale")
}

Rules:
- Use the JD's exact phrasing in mustHaveKeywords/niceToHaveKeywords (these will be matched against the resume).
- Do not invent anything not implied by the JD.
- Keywords should be the literal phrases ATS scanners look for.

JOB DESCRIPTION:
"""
${jobDescription}
"""`;

    const analysis = await callJsonModel<unknown>(ANALYZE_SYSTEM, userPrompt);
    res.json(analysis);
  } catch (err) {
    req.log.error({ err }, "analyze-jd failed");
    res
      .status(500)
      .json({ error: err instanceof Error ? err.message : "Failed to analyze" });
  }
});

const TAILOR_SYSTEM = `You are an elite resume strategist who has placed engineers and operators at FAANG, top startups, and Fortune 500 companies.
Your specialty: rewriting a candidate's MASTER resume to precisely match a target job description so it
(1) sails through ATS keyword scanners and
(2) reads as a credible, technically-accurate fit to a hiring manager — never as keyword-stuffed.

CORE RULES (non-negotiable):
- Never invent experience, employers, dates, degrees, certifications, metrics, or technologies the candidate does not already claim.
- Reframe and re-emphasize what already exists. You may surface a tool/technology the candidate listed elsewhere (e.g. in skills) into a bullet where it plausibly applied.
- Mirror the JD's exact phrasing for must-have keywords whenever the underlying work supports it. Place them in bullets, summary, and skills — naturally, not as a list dump.
- Quantify outcomes wherever the master resume already provides numbers; do not fabricate numbers.
- Use strong action verbs. Past tense for past roles, present tense for current.
- Keep bullets to one line each (<= 28 words). One impact per bullet: action -> method -> result.
- Maintain a clean, ATS-safe markdown structure: # Name, contact line, ## Summary, ## Experience, ### Role headings, ## Skills, ## Education. No tables, no columns, no images, no emojis, no exotic unicode.
- Reorder/rephrase Skills section to lead with the JD's must-have technologies the candidate has.
- Cut content that is irrelevant to the target role to make room — but do not delete employment history.

Return ONLY valid JSON. No commentary. No markdown fences around the JSON.`;

router.post("/tailor", async (req, res) => {
  try {
    const { masterResume, jobDescription, targetRole, notes } =
      TailorResumeBody.parse(req.body);

    const userPrompt = `Tailor the MASTER RESUME below to the TARGET JOB DESCRIPTION.

${targetRole ? `Target role (candidate-stated): ${targetRole}\n` : ""}${notes ? `Candidate notes: ${notes}\n` : ""}
Return JSON with this exact shape:
{
  "tailoredResume": string,           // FULL tailored resume in clean markdown, ATS-friendly
  "matchScore": integer 0-100,        // overall fit vs JD
  "atsScore": integer 0-100,          // ATS-friendliness (formatting + keyword density + section labels)
  "roleTitle": string,                // role from JD
  "seniority": string,
  "summaryLine": string,              // one-line professional summary tailored to JD (<= 30 words)
  "keywordCoverage": [                // 12-25 of the JD's most important keywords
    { "keyword": string, "present": boolean, "importance": "must" | "nice" }
  ],
  "keywordsAdded": string[],          // keywords newly surfaced in the tailored resume vs master
  "keywordsMissing": string[],        // must-have keywords the candidate truly lacks (be honest)
  "sectionsChanged": string[],        // e.g. ["Summary", "Experience: Acme Corp", "Skills"]
  "bulletChanges": [                  // 5-12 representative bullet rewrites
    { "section": string, "original": string, "rewritten": string, "rationale": string }
  ],
  "atsTips": string[],                // 3-6 concrete formatting/keyword tips for THIS resume
  "gapAnalysis": string[],            // 3-6 honest gaps + how to address (cover letter angle, project, cert, etc.)
  "analysis": {                       // same shape as analyze-jd
    "roleTitle": string,
    "company": string,
    "seniority": string,
    "summary": string,
    "hardSkills": string[],
    "softSkills": string[],
    "technologies": string[],
    "responsibilities": string[],
    "mustHaveKeywords": string[],
    "niceToHaveKeywords": string[],
    "domainSignals": string[]
  }
}

Scoring guidance:
- matchScore considers: keyword coverage, technology overlap, seniority alignment, domain fit, responsibility overlap.
- atsScore considers: standard section headers, no tables/columns, keyword density without stuffing, parseable contact line, consistent date format.
- Be calibrated: scores above 90 are reserved for near-perfect fits. Strong-but-imperfect matches are 75-88.

MASTER RESUME:
"""
${masterResume}
"""

TARGET JOB DESCRIPTION:
"""
${jobDescription}
"""`;

    const result = await callJsonModel<unknown>(TAILOR_SYSTEM, userPrompt);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "tailor failed");
    res
      .status(500)
      .json({ error: err instanceof Error ? err.message : "Failed to tailor" });
  }
});

const SCORE_SYSTEM = `You are an ATS scoring engine and senior recruiter. Return ONLY valid JSON. No commentary.`;

router.post("/score", async (req, res) => {
  try {
    const { resume, jobDescription } = ScoreResumeBody.parse(req.body);

    const userPrompt = `Score this resume against the job description. Return JSON:
{
  "matchScore": integer 0-100,
  "atsScore": integer 0-100,
  "keywordsMatched": string[],   // JD keywords found in resume
  "keywordsMissing": string[],   // important JD keywords NOT in resume
  "suggestions": string[]        // 3-6 concrete improvements
}

RESUME:
"""
${resume}
"""

JOB DESCRIPTION:
"""
${jobDescription}
"""`;

    const result = await callJsonModel<unknown>(SCORE_SYSTEM, userPrompt);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "score failed");
    res
      .status(500)
      .json({ error: err instanceof Error ? err.message : "Failed to score" });
  }
});

export default router;
