const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type ResumeActionRequest = {
  action?: "enhance-bullet" | "generate-summary" | "extract-links";
  text?: string;
  role?: string;
  skills?: string;
  experienceYears?: number;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  website?: string;
};

const jsonResponse = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const normalizeUrl = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const url = new URL(trimmed);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only HTTP(S) links are allowed");
  }
  return url.toString();
};

const htmlToText = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const extractGithubUsername = (url: string) => {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes("github.com")) return null;
    const [firstSegment] = parsed.pathname.split("/").filter(Boolean);
    return firstSegment || null;
  } catch {
    return null;
  }
};

const fetchPageText = async (url: string) => {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (!response.ok) {
      throw new Error(`Could not fetch profile page (${response.status})`);
    }

    const html = await response.text();
    const text = htmlToText(html).slice(0, 9000);
    return text;
  } catch (error) {
    console.error(`Failed to fetch ${url}:`, error);
    return "";
  }
};

const fetchGithubContext = async (githubUrl: string) => {
  const username = extractGithubUsername(githubUrl);
  if (!username) return null;

  try {
    const [profileRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`),
      fetch(`https://api.github.com/users/${username}/repos?sort=updated&per_page=8`),
    ]);

    if (!profileRes.ok || !reposRes.ok) {
      throw new Error("GitHub API request failed");
    }

    const profile = await profileRes.json();
    const repos = await reposRes.json();

    const languages = Array.from(
      new Set(
        repos
          .map((repo: { language?: string }) => repo.language)
          .filter(Boolean)
          .slice(0, 10),
      ),
    );

    const projects = repos.slice(0, 5).map((repo: { name: string; description?: string; language?: string }) => ({
      name: repo.name,
      desc: repo.description || "",
      tech: repo.language || "",
    }));

    return {
      name: profile.name || "",
      bio: profile.bio || "",
      location: profile.location || "",
      email: profile.email || "",
      blog: profile.blog || "",
      languages,
      projects,
    };
  } catch (error) {
    console.error("Failed to fetch GitHub context:", error);
    return null;
  }
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = (await req.json()) as ResumeActionRequest;
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

    // ── 1. Action: AI Bullet Point Enhancer ──
    if (body.action === "enhance-bullet" && body.text) {
      if (!LOVABLE_API_KEY) {
        return jsonResponse({ error: "LOVABLE_API_KEY is not configured" }, 500);
      }

      const prompt = `You are a professional ATS resume editor. Rewrite the following resume experience bullet points or job description to make them high-impact, ATS-optimized, quantifiable, and beginning with strong past-tense action verbs (e.g. Architected, Engineered, Spearheaded, Accelerated, Streamlined).
Role Context: ${body.role || "Professional"}
Input:
${body.text}

Formatting Rules:
1. Return bullet points where each line starts with "• ".
2. Include quantifiable achievements/metrics where natural.
3. Keep the original factual meaning intact.
4. Output ONLY the improved bullet points with zero conversational filler or explanations.`;

      const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          temperature: 0.3,
          messages: [
            { role: "system", content: "You are an expert executive resume writer and ATS optimizer." },
            { role: "user", content: prompt },
          ],
        }),
      });

      if (!aiRes.ok) {
        const errorText = await aiRes.text();
        return jsonResponse({ error: `AI gateway failed (${aiRes.status}): ${errorText}` }, aiRes.status);
      }

      const aiData = await aiRes.json();
      const enhancedText = aiData?.choices?.[0]?.message?.content?.trim() || body.text;
      return jsonResponse({ enhancedText });
    }

    // ── 2. Action: Extract profile links ──
    const links = {
      linkedin: body.linkedin ? normalizeUrl(body.linkedin).slice(0, 2048) : "",
      github: body.github ? normalizeUrl(body.github).slice(0, 2048) : "",
      portfolio: body.portfolio ? normalizeUrl(body.portfolio).slice(0, 2048) : "",
      website: body.website ? normalizeUrl(body.website).slice(0, 2048) : "",
    };

    if (!Object.values(links).some(Boolean)) {
      return jsonResponse({ error: "At least one profile link or recognized action is required" }, 400);
    }

    if (!LOVABLE_API_KEY) {
      return jsonResponse({ error: "LOVABLE_API_KEY is not configured" }, 500);
    }

    const githubContext = links.github ? await fetchGithubContext(links.github) : null;

    const [linkedinText, portfolioText, websiteText] = await Promise.all([
      links.linkedin ? fetchPageText(links.linkedin) : Promise.resolve(""),
      links.portfolio ? fetchPageText(links.portfolio) : Promise.resolve(""),
      links.website ? fetchPageText(links.website) : Promise.resolve(""),
    ]);

    const systemPrompt =
      "You are a resume parser. Build concise, ATS-friendly resume data from profile links. Use only evidence from the provided content. If data is missing, return empty strings/arrays. Never invent company names, dates, or education.";

    const userPrompt = `Create resume JSON from these sources:\n\nLINKS:\n${JSON.stringify(links, null, 2)}\n\nGITHUB CONTEXT:\n${JSON.stringify(githubContext, null, 2)}\n\nLINKEDIN TEXT:\n${linkedinText}\n\nPORTFOLIO TEXT:\n${portfolioText}\n\nWEBSITE TEXT:\n${websiteText}`;

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "build_resume_data",
              description: "Return ATS resume fields extracted from source links",
              parameters: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  email: { type: "string" },
                  phone: { type: "string" },
                  location: { type: "string" },
                  summary: { type: "string" },
                  skills: { type: "string" },
                  education: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        school: { type: "string" },
                        degree: { type: "string" },
                        year: { type: "string" },
                      },
                      required: ["school", "degree", "year"],
                      additionalProperties: false,
                    },
                  },
                  experience: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        company: { type: "string" },
                        role: { type: "string" },
                        period: { type: "string" },
                        desc: { type: "string" },
                      },
                      required: ["company", "role", "period", "desc"],
                      additionalProperties: false,
                    },
                  },
                  projects: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        name: { type: "string" },
                        desc: { type: "string" },
                        tech: { type: "string" },
                      },
                      required: ["name", "desc", "tech"],
                      additionalProperties: false,
                    },
                  },
                },
                required: [
                  "name",
                  "email",
                  "phone",
                  "location",
                  "summary",
                  "skills",
                  "education",
                  "experience",
                  "projects",
                ],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: {
          type: "function",
          function: { name: "build_resume_data" },
        },
      }),
    });

    if (!aiRes.ok) {
      const text = await aiRes.text();
      if (aiRes.status === 429) {
        return jsonResponse({ error: "Rate limits exceeded, please try again later." }, 429);
      }
      if (aiRes.status === 402) {
        return jsonResponse({ error: "Payment required, please add Lovable AI credits." }, 402);
      }
      return jsonResponse({ error: `AI extraction failed (${aiRes.status}): ${text}` }, 500);
    }

    const aiData = await aiRes.json();
    const toolCall = aiData?.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      return jsonResponse({ error: "AI returned an invalid extraction payload." }, 500);
    }

    const parsed = JSON.parse(toolCall.function.arguments);

    const warnings: string[] = [];
    if (!linkedinText && links.linkedin) {
      warnings.push("LinkedIn content may be partially restricted without public profile access.");
    }

    return jsonResponse({
      resumeData: parsed,
      warnings,
      sourcesUsed: {
        linkedin: Boolean(linkedinText),
        github: Boolean(githubContext),
        portfolio: Boolean(portfolioText),
        website: Boolean(websiteText),
      },
    });
  } catch (error) {
    console.error("auto-fill-resume error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return jsonResponse({ error: message }, 500);
  }
});
