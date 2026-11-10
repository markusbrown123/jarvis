# Disclosure rules: what we follow and why

Researched 2026-11-10. Rules change; recheck before the first post goes up and again before the first paid deal. This is a working summary, not legal advice.

## Instagram / Meta
- Instagram renamed its "AI creator" label to **"AI-generated profile"**. It is meant for profiles whose featured person was generated or substantially created with AI. Creators who don't label such a profile can have their reach reduced; those who use the label are not penalised just for having an AI person. ([TechCrunch, 2026-08-31](https://techcrunch.com/2026/08/31/instagram-puts-new-limits-on-undisclosed-ai-profiles/); also [Engadget](https://www.engadget.com/2162426/instagram-is-testing-optional-ai-creator-labels/)). The article does not give an effective date; check the live Instagram settings when Markus creates the account.
- Meta's **"AI info"** label applies to individual posts, Reels and Stories, either added by Meta when it detects AI signals or by the creator disclosing. Third-party summaries say self-disclosure is mandatory for realistic synthetic video and audio, and not strictly required for AI stills, but we label everything anyway because the whole account is AI ([Hootsuite](https://blog.hootsuite.com/ai-disclosure-policy-for-instagram/), [Mintface](https://mintface.ai/blog/instagram-ai-content-policy-2026)). These are secondary sources: confirm against Meta's own help pages when setting up.
- **Our rule:** AI-generated profile label on, "AI" in the bio, the post-level AI label on every post and Reel, plain answers when asked.

## FTC (US) for paid partnerships
- Virtual influencers can be endorsers; a material connection (payment, free product, affiliate commission) must be disclosed clearly and conspicuously (16 CFR Part 255). When the endorser is AI, expect two disclosures: the sponsorship and the AI nature. No FTC rule forces every virtual influencer to say it is AI, but hiding it matters more where the ad relies on viewers thinking she's human ([Coblentz Law](https://www.coblentzlaw.com/news/ai-assisted-replicated-and-synthetic-influencers-legal-risks-and-when-to-disclose-ai/), [Sirency](https://www.sirency.com/blog/ai-influencer-sponsorship-disclosure), [Promise Legal](https://blog.promise.legal/startup-central/ftc-ai-disclosure-rules-creators-2026/)).
- An endorser represented as using a product must be a bona fide user. An AI character cannot be, so we avoid "I use / I love / I've tried" claims in sponsored posts and use "styled with", "featuring", "paid partnership with".
- Use Instagram's **Paid partnership** label in addition to any caption text.

## What this means in practice (enforced by `tools/caption_lint.py`)
1. Every caption is checked for banned real-experience phrases and hype words.
2. Sponsored captions must contain a sponsorship disclosure and an AI line.
3. Max five hashtags.
4. The linter is a safety net, not a replacement for Markus reading each caption.

## Still unverified
- Exact current wording and location of Meta's own policy pages (secondary sources used above).
- Non-US rules (EU AI Act transparency duties apply to AI-generated content from August 2026 according to some summaries; not verified here). Relevant only if we target EU audiences or EU brands.
